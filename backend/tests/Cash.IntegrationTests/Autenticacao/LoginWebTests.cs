using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using Cash.Api.Authentication;
using Cash.Application.Contracts.Autenticacao;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Cash.IntegrationTests.Autenticacao;

/// <summary>
/// Valida o fluxo completo de login, renovação e logout do BFF Web com cookie opaco e proteção antiforgery.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class LoginWebTests(BancoDeTestesFixture banco)
{
    private sealed class ProvedorFixoStub(Identidade identidade) : IIdentidadeProvider
    {
        public Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken cancellationToken) =>
            Task.FromResult<Credencial?>(new Credencial(identidade, "segredo-sintetico"));

        public Task<Credencial?> EntrarComCodigoPkceAsync(string codigoAutorizacao, string verificadorPkce, CancellationToken cancellationToken) =>
            Task.FromResult<Credencial?>(new Credencial(identidade, "segredo-google-sintetico", "Pessoa Google"));

        public Task<Credencial?> EntrarComIdTokenGoogleAsync(string idToken, string nonce, CancellationToken cancellationToken) =>
            Task.FromResult<Credencial?>(new Credencial(identidade, "segredo-google-idtoken-sintetico", "Pessoa Google"));

        public Task<Credencial?> RenovarAsync(string tokenRenovacao, CancellationToken cancellationToken) =>
            Task.FromResult<Credencial?>(new Credencial(identidade, "rotacao-sintetica"));
    }

    [Fact]
    public async Task FluxoBffWeb_DeveValidarCsrfEmitirCookieSeguroRenovarEEncerrarSessaoAsync()
    {
        var identidade = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        await banco.InserirSessaoAuthAsync(identidade);

        var provaProxy = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        await using var host = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("Auth:Proxy", provaProxy);
            builder.ConfigureServices(servicos =>
            {
                servicos.AddDataProtection().UseEphemeralDataProtectionProvider();
                servicos.AddSingleton(banco.App);
                servicos.AddSingleton<IIdentidadeProvider>(new ProvedorFixoStub(identidade));
            });
        });

        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost")
        });
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, provaProxy);

        var credenciais = new {
            email = "teste@example.invalid",
            senha = "teste"
        };
        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsJsonAsync("/auth/entrar", credenciais)).StatusCode);

        await AtualizarTokenCsrfAsync(cliente);

        var login = await cliente.PostAsJsonAsync("/auth/entrar", credenciais);
        Assert.Equal(HttpStatusCode.NoContent, login.StatusCode);

        var cookieSessao = login.Headers
            .GetValues("Set-Cookie")
            .Single(valor => valor.StartsWith($"{PoliticaDeEntrada.CookieSessao}=", StringComparison.Ordinal));
        var cookieMinusculo = cookieSessao.ToLowerInvariant();

        foreach (var atributo in new[] { "secure", "httponly", "samesite=lax", "path=/" })
        {
            Assert.Contains(atributo, cookieMinusculo);
        }

        Assert.DoesNotContain("domain=", cookieMinusculo);
        Assert.DoesNotContain("sintetico", cookieSessao);

        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsync("/auth/renovar", content: null)).StatusCode);

        await AtualizarTokenCsrfAsync(cliente);
        Assert.Equal(HttpStatusCode.NoContent, (await cliente.PostAsync("/auth/renovar", content: null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync("/api/sessao/")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await cliente.PostAsJsonAsync("/api/sessao/sair", new {
            todas = false
        })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync("/api/sessao/")).StatusCode);
    }

    [Fact]
    public async Task CsrfAtrasDeTerminacaoTls_DeveAceitarXForwardedProtoHttpsAsync()
    {
        var provaProxy = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        await using var host = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("Auth:Proxy", provaProxy);
            builder.ConfigureServices(servicos =>
            {
                servicos.AddDataProtection().UseEphemeralDataProtectionProvider();
                servicos.AddSingleton(banco.App);
            });
        });

        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("http://localhost")
        });
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, provaProxy);
        cliente.DefaultRequestHeaders.Add("X-Forwarded-Proto", "https");

        await AtualizarTokenCsrfAsync(cliente);
    }

    private sealed class ContaHttpStub(string jwt) : HttpMessageHandler
    {
        internal List<string> Chamadas { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var destino = request.RequestUri!;
            Assert.Equal("auth.example.invalid", destino.Host);
            Chamadas.Add(destino.PathAndQuery);
            if (destino.AbsolutePath.EndsWith("/verify", StringComparison.Ordinal))
            {
                var corpo = await request.Content!.ReadAsStringAsync(cancellationToken);
                if (corpo.Contains("000000", StringComparison.Ordinal))
                {
                    return new HttpResponseMessage(HttpStatusCode.Forbidden);
                }
                Assert.Contains(corpo.Contains("cadastro@", StringComparison.Ordinal) ? "signup" : "recovery", corpo);
                return new HttpResponseMessage(HttpStatusCode.OK) {
                    Content = JsonContent.Create(new { access_token = jwt, refresh_token = "sintetico" })
                };
            }
            if (destino.AbsolutePath is "/auth/v1/recover" or "/auth/v1/signup" or "/auth/v1/resend")
            {
                Assert.Equal("?redirect_to=https://app.invalid/entrar", Uri.UnescapeDataString(destino.Query));
                return new HttpResponseMessage(HttpStatusCode.UnprocessableEntity);
            }
            Assert.Equal(jwt, request.Headers.Authorization?.Parameter);
            return new HttpResponseMessage(HttpStatusCode.OK);
        }
    }

    [Fact]
    public async Task Recuperacao_DeveExigirProxyCsrfCodigoERevogarSessoesAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        await banco.InserirSessaoAuthAsync(contexto.Pessoa);
        var sessoes = new Cash.Infrastructure.Repositories.SessaoRepository(banco.App);
        Assert.NotNull(await sessoes.ConsultarPorBearerAsync(contexto.Pessoa, CancellationToken.None));
        using var stub = new ContaHttpStub(contexto.GerarTokenBearer());
        await using var host = contexto.CriarHost(configurar: builder =>
        {
            builder.UseSetting("Auth:OrigemWeb", "https://app.invalid");
            builder.ConfigureServices(servicos =>
            {
                servicos.AddSingleton<ISessaoRepository>(sessoes);
                servicos.AddHttpClient(nameof(SupabaseAuthProvider)).ConfigurePrimaryHttpMessageHandler(() => stub);
            });
        });
        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        const string email = "conta@example.invalid";
        const string senha = "nova senha de teste";
        const string recuperar = "/auth/recuperar-senha";
        const string redefinir = "/auth/redefinir-senha";
        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsJsonAsync(recuperar, new {
            email
        })).StatusCode);
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);
        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsJsonAsync(recuperar, new {
            email
        })).StatusCode);
        await AtualizarTokenCsrfAsync(cliente);
        Assert.Equal(HttpStatusCode.BadRequest, (await cliente.PostAsJsonAsync(recuperar, new {
            email,
            redirect = "https://externo.invalid"
        })).StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, (await cliente.PostAsJsonAsync(recuperar, new {
            email
        })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await cliente.PostAsJsonAsync(redefinir, new {
            email,
            senha,
            codigo = "000000"
        })).StatusCode);
        Assert.NotNull(await sessoes.ConsultarPorBearerAsync(contexto.Pessoa, CancellationToken.None));
        using var resposta = await cliente.PostAsJsonAsync(redefinir, new {
            email,
            senha,
            codigo = "12345678"
        });
        Assert.Equal(HttpStatusCode.NoContent, resposta.StatusCode);
        Assert.True(resposta.Headers.CacheControl?.NoStore);
        Assert.False(resposta.Headers.Contains("Set-Cookie"));
        Assert.Null(await sessoes.ConsultarPorBearerAsync(contexto.Pessoa, CancellationToken.None));
        Assert.Equal("/auth/v1/user", stub.Chamadas[^2]);
        Assert.Equal("/auth/v1/logout?scope=global", stub.Chamadas[^1]);
    }

    [Fact]
    public async Task Cadastro_DeveResponderSemEnumerarLimitarTentativasENaoAbrirSessaoAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        using var stub = new ContaHttpStub(contexto.GerarTokenBearer());
        await using var host = contexto.CriarHost(configurar: builder =>
        {
            builder.UseSetting("Auth:OrigemWeb", "https://app.invalid");
            builder.ConfigureServices(servicos =>
                servicos.AddHttpClient(nameof(SupabaseAuthProvider)).ConfigurePrimaryHttpMessageHandler(() => stub));
        });
        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);
        await AtualizarTokenCsrfAsync(cliente);
        const string email = "cadastro@example.invalid";
        const string confirmar = "/auth/confirmar-email";
        var pedido = new {
            email,
            senha = "uma frase longa de teste"
        };
        Assert.Equal(HttpStatusCode.Accepted, (await cliente.PostAsJsonAsync("/auth/registrar", pedido)).StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, (await cliente.PostAsJsonAsync("/auth/registrar", pedido)).StatusCode);
        Assert.Single(stub.Chamadas);
        Assert.StartsWith("/auth/v1/signup?", stub.Chamadas[0]);
        using var resposta = await cliente.PostAsJsonAsync(confirmar, new {
            email,
            codigo = "01234567"
        });
        Assert.Equal(HttpStatusCode.NoContent, resposta.StatusCode);
        Assert.False(resposta.Headers.Contains("Set-Cookie"));
        Assert.Empty(await resposta.Content.ReadAsByteArrayAsync());
        Assert.Equal("/auth/v1/logout?scope=local", stub.Chamadas[^1]);
        var invalido = new {
            email,
            codigo = "000000"
        };
        for (var tentativa = 0; tentativa < 4; tentativa++)
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await cliente.PostAsJsonAsync(confirmar, invalido)).StatusCode);
        }
        Assert.Equal(HttpStatusCode.TooManyRequests, (await cliente.PostAsJsonAsync(confirmar, invalido)).StatusCode);
    }

    private static async Task AtualizarTokenCsrfAsync(HttpClient cliente)
    {
        var resposta = await cliente.GetAsync("/auth/csrf");
        Assert.Equal(HttpStatusCode.NoContent, resposta.StatusCode);

        var cookieCsrf = resposta.Headers
            .GetValues("Set-Cookie")
            .Single(valor => valor.StartsWith("XSRF-TOKEN=", StringComparison.Ordinal));
        var token = cookieCsrf.Split(';')[0].Split('=')[1];

        cliente.DefaultRequestHeaders.Remove("X-XSRF-TOKEN");
        cliente.DefaultRequestHeaders.Add("X-XSRF-TOKEN", token);
    }
}
