using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Cash.Api.Authentication;
using Cash.Application.Contracts.Autenticacao;
using Cash.Infrastructure.Data;
using Cash.Infrastructure.Repositories;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

namespace Cash.IntegrationTests.Autenticacao;

/// <summary>
/// Valida a exclusão definitiva de conta: remoção isolada de todas as tabelas do titular sob RLS
/// e fluxo HTTP com antiforgery, código por e-mail, revogação global e exclusão no provedor de identidade.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class ExclusaoContaTests(BancoDeTestesFixture banco)
{
    private const string RotaSolicitar = "/api/sessao/excluir-conta/solicitar";
    private const string RotaConfirmar = "/api/sessao/excluir-conta/confirmar";

    private sealed class ExclusaoHttpStub(
        Guid usuario,
        string email,
        string jwt,
        Func<Task> aoExcluirNoProvedor) : HttpMessageHandler
    {
        internal List<string> Chamadas { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            var destino = request.RequestUri!;
            Assert.Equal("auth.example.invalid", destino.Host);
            Chamadas.Add($"{request.Method.Method} {destino.PathAndQuery}");

            var caminhoUsuario = $"/auth/v1/admin/users/{usuario:D}";
            if (request.Method == HttpMethod.Get && destino.AbsolutePath == caminhoUsuario)
            {
                Assert.Equal("admin-sintetica", request.Headers.Authorization?.Parameter);
                return new HttpResponseMessage(HttpStatusCode.OK) {
                    Content = JsonContent.Create(new { id = usuario.ToString("D"), email })
                };
            }

            if (request.Method == HttpMethod.Post && destino.AbsolutePath == "/auth/v1/otp")
            {
                var corpo = await request.Content!.ReadAsStringAsync(cancellationToken);
                Assert.Contains(email, corpo, StringComparison.Ordinal);
                Assert.Contains("\"create_user\":false", corpo, StringComparison.Ordinal);
                return new HttpResponseMessage(HttpStatusCode.OK);
            }

            if (request.Method == HttpMethod.Post && destino.AbsolutePath == "/auth/v1/verify")
            {
                var corpo = await request.Content!.ReadAsStringAsync(cancellationToken);
                Assert.Contains("\"type\":\"email\"", corpo, StringComparison.Ordinal);
                if (corpo.Contains("000000", StringComparison.Ordinal))
                {
                    return new HttpResponseMessage(HttpStatusCode.Forbidden);
                }

                return new HttpResponseMessage(HttpStatusCode.OK) {
                    Content = JsonContent.Create(new { access_token = jwt, refresh_token = "sintetico" })
                };
            }

            if (request.Method == HttpMethod.Post && destino.PathAndQuery == "/auth/v1/logout?scope=global")
            {
                Assert.Equal(jwt, request.Headers.Authorization?.Parameter);
                return new HttpResponseMessage(HttpStatusCode.OK);
            }

            if (request.Method == HttpMethod.Delete && destino.AbsolutePath == caminhoUsuario)
            {
                Assert.Equal("admin-sintetica", request.Headers.Authorization?.Parameter);
                await aoExcluirNoProvedor();
                return new HttpResponseMessage(HttpStatusCode.OK);
            }

            return new HttpResponseMessage(HttpStatusCode.InternalServerError);
        }
    }

    [Fact]
    public async Task ExcluirDadosUsuario_DeveRemoverTodasAsTabelasDoTitularEPreservarOutroUsuarioAsync()
    {
        var usuarioA = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var usuarioB = new Identidade(Guid.NewGuid(), Guid.NewGuid());

        await PopularContaCompletaAsync(usuarioA);
        await PopularContaCompletaAsync(usuarioB);

        var sessoes = new SessaoRepository(banco.App);
        await sessoes.ExcluirDadosUsuarioAsync(usuarioA.Usuario, CancellationToken.None);

        var tabelas = new[]
        {
            "financeiro.transacoes",
            "financeiro.condicoes",
            "financeiro.fixos",
            "financeiro.cartoes",
            "financeiro.planos",
            "financeiro.recibos",
            "financeiro.outbox",
            "financeiro.revisoes",
            "privado.perfis",
            "privado.sessoes",
            "privado.revogacoes"
        };

        foreach (var tabela in tabelas)
        {
            Assert.Equal(0L, await ContarLinhasAsync(tabela, usuarioA.Usuario));
            Assert.True(await ContarLinhasAsync(tabela, usuarioB.Usuario) >= 1L, $"Tabela {tabela} do usuário B foi afetada.");
        }
    }

    [Fact]
    public async Task FluxoHttpExclusao_DeveExigirAntiforgeryValidarCodigoRemoverDadosEExcluirNoProvedorAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        await PopularContaCompletaAsync(contexto.Pessoa);

        var sessoes = new SessaoRepository(banco.App);
        const string email = "exclusao@example.invalid";
        using var stub = new ExclusaoHttpStub(
            contexto.Pessoa.Usuario,
            email,
            contexto.GerarTokenBearer(),
            async () =>
            {
                await using var cmd = banco.Admin.CreateCommand("DELETE FROM auth.sessions WHERE user_id = $1");
                cmd.Parameters.AddWithValue(contexto.Pessoa.Usuario);
                await cmd.ExecuteNonQueryAsync();
            });

        await using var host = contexto.CriarHost(configurar: builder =>
        {
            builder.UseSetting("Auth:AdminKey", "admin-sintetica");
            builder.ConfigureServices(servicos =>
            {
                servicos.AddSingleton<ISessaoRepository>(sessoes);
                servicos.AddHttpClient(nameof(SupabaseAuthProvider)).ConfigurePrimaryHttpMessageHandler(() => stub);
            });
        });

        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost")
        });

        // Sem autenticação -> 401
        Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.PostAsync(RotaSolicitar, content: null)).StatusCode);

        // Abre sessão Bearer para consultar estado e testar fluxo completo
        cliente.DefaultRequestHeaders.Authorization = new("Bearer", contexto.GerarTokenBearer());

        // Solicitar código -> 202 Accepted
        Assert.Equal(HttpStatusCode.Accepted, (await cliente.PostAsync(RotaSolicitar, content: null)).StatusCode);
        // Reenvio imediato dentro da janela de 1 minuto -> 429 Too Many Requests
        Assert.Equal(HttpStatusCode.TooManyRequests, (await cliente.PostAsync(RotaSolicitar, content: null)).StatusCode);

        // Código malformado -> 400 Bad Request
        Assert.Equal(HttpStatusCode.BadRequest, (await cliente.PostAsJsonAsync(RotaConfirmar, new {
            codigo = "abc"
        })).StatusCode);

        // Código incorreto -> 400 Bad Request e dados preservados
        Assert.Equal(HttpStatusCode.BadRequest, (await cliente.PostAsJsonAsync(RotaConfirmar, new {
            codigo = "000000"
        })).StatusCode);
        Assert.Equal(1L, await ContarLinhasAsync("financeiro.cartoes", contexto.Pessoa.Usuario));

        // Código válido -> 204 No Content, dados apagados e conta excluída no provedor
        var confirmacao = await cliente.PostAsJsonAsync(RotaConfirmar, new {
            codigo = "12345678"
        });
        Assert.Equal(HttpStatusCode.NoContent, confirmacao.StatusCode);
        Assert.True(confirmacao.Headers.CacheControl?.NoStore);

        Assert.Equal(0L, await ContarLinhasAsync("financeiro.cartoes", contexto.Pessoa.Usuario));
        Assert.Equal(0L, await ContarLinhasAsync("financeiro.transacoes", contexto.Pessoa.Usuario));
        Assert.Equal(0L, await ContarLinhasAsync("privado.sessoes", contexto.Pessoa.Usuario));
        Assert.Equal($"DELETE /auth/v1/admin/users/{contexto.Pessoa.Usuario:D}", stub.Chamadas[^1]);

        // Sessão não funciona mais após exclusão
        Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync("/api/sessao/")).StatusCode);
    }

    [Fact]
    public async Task FluxoWebExclusao_DeveExigirAntiforgeryERetornar503SemAdminKeyAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        await using var host = contexto.CriarHost();
        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost")
        });

        cliente.DefaultRequestHeaders.Add("Cookie", $"{PoliticaDeEntrada.CookieSessao}={contexto.CookieOpaco}");
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);

        var sessaoResp = await cliente.GetAsync("/api/sessao/");
        Assert.Equal(HttpStatusCode.OK, sessaoResp.StatusCode);
        var antiforgery = JsonSerializer.Deserialize<JsonElement>(await sessaoResp.Content.ReadAsStringAsync())
            .GetProperty("antiforgery").GetString()!;

        // Sem X-XSRF-TOKEN -> 403 Forbidden
        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsync(RotaSolicitar, content: null)).StatusCode);

        // Com X-XSRF-TOKEN mas sem Auth:AdminKey -> 503 Service Unavailable
        cliente.DefaultRequestHeaders.Add("X-XSRF-TOKEN", antiforgery);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await cliente.PostAsync(RotaSolicitar, content: null)).StatusCode);
    }

    private async Task PopularContaCompletaAsync(Identidade identidade)
    {
        await banco.InserirSessaoCompletaAsync(identidade);
        var sessoes = new SessaoRepository(banco.App);
        var perfis = new PerfilRepository(banco.App);
        await perfis.SalvarNomeAsync(identidade.Usuario, "Titular Teste", CancellationToken.None);
        await sessoes.RevogarAsync(identidade, todas: true, CancellationToken.None);
        // Reinsere sessão ativa após criar barreira em privado.revogacoes para ambos existirem no banco
        await using (var cmd = banco.Admin.CreateCommand("UPDATE privado.sessoes SET revogada = false WHERE id = $1"))
        {
            cmd.Parameters.AddWithValue(identidade.Sessao);
            await cmd.ExecuteNonQueryAsync();
        }
        await using (var cmd = banco.Admin.CreateCommand("UPDATE privado.revogacoes SET ate = now() - interval '1 hour' WHERE usuario = $1"))
        {
            cmd.Parameters.AddWithValue(identidade.Usuario);
            await cmd.ExecuteNonQueryAsync();
        }

        var transacao = new TransacaoDoUsuario(banco.App);
        await transacao.ExecutarAsync(identidade, async (conexao, ct) =>
        {
            var cartaoId = Guid.NewGuid();
            var fixoId = Guid.NewGuid();
            var transacaoId = Guid.NewGuid();
            var planoId = Guid.NewGuid();
            var reciboChave = Guid.NewGuid();

            await RevisaoDaConta.AvancarAsync(conexao, ct);
            await ExecutarSqlAsync(conexao, "INSERT INTO financeiro.cartoes (id, nome) VALUES ($1, 'Cartão Teste')", ct, cartaoId);
            await ExecutarSqlAsync(conexao, "INSERT INTO financeiro.fixos (id, versao, dia) VALUES ($1, 1, 10)", ct, fixoId);
            await ExecutarSqlAsync(conexao, "INSERT INTO financeiro.condicoes (fixo, inicio, descricao, categoria, centavos) VALUES ($1, DATE '2026-12-01', 'Aluguel', 'moradia', 150000)", ct, fixoId);
            await ExecutarSqlAsync(conexao, "INSERT INTO financeiro.transacoes (id, tipo, descricao, categoria, centavos, data, meio, cartao) VALUES ($1, 'despesa', 'Mercado', 'alimentacao', 5000, DATE '2026-12-10', 'cartao', $2)", ct, transacaoId, cartaoId);
            await ExecutarSqlAsync(conexao, "INSERT INTO financeiro.planos (id, versao, renda, guardado, objetivo, percentual, nome) VALUES ($1, 1, 500000, 100000, 1000000, 20, 'Reserva')", ct, planoId);
            await ExecutarSqlAsync(conexao, "INSERT INTO financeiro.recibos (chave, conteudo, id, versao, revisao) VALUES ($1, $2, $3, 1, 1)", ct, reciboChave, new byte[] { 1, 2, 3 }, transacaoId);
            await ExecutarSqlAsync(conexao, "INSERT INTO financeiro.outbox (geracao, revisao) SELECT geracao, revisao FROM financeiro.revisoes WHERE usuario = financeiro.usuario()", ct);
            return true;
        }, CancellationToken.None);
    }

    private static async Task ExecutarSqlAsync(NpgsqlConnection conexao, string sql, CancellationToken ct, params object[] parametros)
    {
        await using var comando = new NpgsqlCommand(sql, conexao);
        foreach (var parametro in parametros)
        {
            comando.Parameters.AddWithValue(parametro);
        }
        await comando.ExecuteNonQueryAsync(ct);
    }

    private async Task<long> ContarLinhasAsync(string tabela, Guid usuario)
    {
        await using var comando = banco.Admin.CreateCommand($"SELECT count(*) FROM {tabela} WHERE usuario = $1");
        comando.Parameters.AddWithValue(usuario);
        return (long)(await comando.ExecuteScalarAsync())!;
    }
}
