using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Cash.Api.Authentication;
using Cash.Application.Cartoes.UseCases.Salvar;
using Cash.Application.Consultas;
using Cash.Application.Contracts.Operacoes;
using Cash.Application.GastosFixos.UseCases.Pagar;
using Cash.Application.GastosFixos.UseCases.Salvar;
using Cash.Application.Planejamento.UseCases.Salvar;
using Cash.Application.Transacoes.UseCases.Registrar;
using Cash.Domain.Entities;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Cash.IntegrationTests.Financeiro;

/// <summary>
/// Verifica endpoints HTTP v1, compatibilidade com OpenAPI v1, Problem Details, ETag/304,
/// paginação com totais globais, cadastros concorrentes e antiforgery Web.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class FinanceiroHttpTests(BancoDeTestesFixture banco)
{
    private const string RotaTransacoes = "/api/v1/transacoes";
    private const string RotaCartoes = "/api/v1/cartoes";
    private const string RotaFixos = "/api/v1/gastos-fixos";
    private const string RotaPlanejamento = "/api/v1/planejamento";

    [Fact]
    public async Task OpenApiETransacoesHttp_DevemPreservarContratoV1ErrosEtagEPaginacaoAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        await using var host = CriarHostFinanceiro(contexto);
        using var cliente = CriarClienteHttps(host);

        var exemplo = ContratoOpenApiHelper.Ler("api-v1.json");
        var entrada = exemplo["comando"]!.Deserialize<NovaTransacao>(JsonSerializerOptions.Web)!;

        Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(RotaTransacoes)).StatusCode);

        cliente.DefaultRequestHeaders.Authorization = new("Bearer", contexto.GerarTokenBearer());

        var openApiGerado = await cliente.GetStringAsync("/openapi/v1.json");
        Assert.True(ContratoOpenApiHelper.Compativel(
            ContratoOpenApiHelper.Ler("openapi-v1.json"),
            JsonNode.Parse(openApiGerado)));

        var respostaCriacao = await cliente.PostAsJsonAsync(RotaTransacoes, exemplo["comando"]);
        Assert.Equal(
            exemplo["recibo"]!.Deserialize<Recibo>(JsonSerializerOptions.Web),
            await respostaCriacao.Content.ReadFromJsonAsync<Recibo>());

        (NovaTransacao Dados, int Status)[] cenarios =
        [
            (entrada with { Chave = Guid.NewGuid(), Centavos = 0 }, 422),
            (entrada with { Chave = Guid.NewGuid(), VersaoEsperada = 1 }, 412),
            (entrada, 200),
            (entrada, 200),
            (entrada with { Centavos = 1 }, 409)
        ];

        foreach (var (dados, statusEsperado) in cenarios)
        {
            var resposta = await cliente.PostAsJsonAsync(RotaTransacoes, dados);
            Assert.Equal(statusEsperado, (int)resposta.StatusCode);

            if (statusEsperado != 200)
            {
                Assert.Equal("application/problem+json", resposta.Content.Headers.ContentType?.MediaType);
            }

            if (statusEsperado == 409)
            {
                Assert.True(ContratoOpenApiHelper.Compativel(
                    exemplo["erro"],
                    await resposta.Content.ReadFromJsonAsync<JsonNode>()));
            }
        }

        Assert.Equal(
            new Recibo(entrada.Id, 1, 1),
            await cliente.GetFromJsonAsync<Recibo>("/api/v1/recibos/" + entrada.Chave));
        Assert.Equal(HttpStatusCode.NotFound, (await cliente.GetAsync("/api/v1/recibos/" + Guid.NewGuid())).StatusCode);
        Assert.Equal(422, (int)(await cliente.GetAsync(RotaTransacoes + "?pagina=0")).StatusCode);
        Assert.Equal(422, (int)(await cliente.GetAsync(RotaTransacoes + "?tamanho=101")).StatusCode);

        const string rotaPagina = RotaTransacoes + "?tamanho=1";
        var primeiraLeitura = await cliente.GetAsync(rotaPagina);
        cliente.DefaultRequestHeaders.IfNoneMatch.Add(primeiraLeitura.Headers.ETag!);
        Assert.Equal(HttpStatusCode.NotModified, (await cliente.GetAsync(rotaPagina)).StatusCode);

        var despesa = entrada with {
            Tipo = Lancamento.TipoDespesa,
            Id = Guid.NewGuid(),
            Chave = Guid.NewGuid(),
            Centavos = 13
        };
        (await cliente.PostAsJsonAsync(RotaTransacoes, despesa)).EnsureSuccessStatusCode();

        var historicoPagina1 = await cliente.GetFromJsonAsync<Historico>(rotaPagina);
        Assert.NotNull(historicoPagina1);
        Assert.Equal(2, historicoPagina1.Revisao);
        Assert.Equal(2, historicoPagina1.Quantidade);
        Assert.Equal(42, historicoPagina1.ReceitasCentavos);
        Assert.Equal(13, historicoPagina1.DespesasCentavos);

        var historicoPagina2 = await cliente.GetFromJsonAsync<Historico>(rotaPagina + "&pagina=2");
        Assert.NotEqual(Assert.Single(historicoPagina1.Itens).Id, Assert.Single(historicoPagina2!.Itens).Id);

        cliente.DefaultRequestHeaders.Authorization = null;
        cliente.DefaultRequestHeaders.Add("Cookie", $"{PoliticaDeEntrada.CookieSessao}={contexto.CookieOpaco}");
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);
        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsJsonAsync(RotaTransacoes, entrada)).StatusCode);
    }

    [Fact]
    public async Task CadastrosHttp_DeveManterPlanejamentoCartoesFixosPagamentosERevisoesConsistentesAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        await using var host = CriarHostFinanceiro(contexto);
        using var cliente = CriarClienteHttps(host);
        cliente.DefaultRequestHeaders.Authorization = new("Bearer", contexto.GerarTokenBearer());

        var pagamento = new Pagamento(
            Guid.NewGuid(),
            Guid.NewGuid(),
            Fixo: Guid.NewGuid(),
            VersaoEsperada: 1,
            Competencia: new DateOnly(2026, 1, 1),
            Lancamento.MeioPix);

        Assert.Equal(422, (int)(await cliente.PostAsJsonAsync(RotaFixos + "/pagamentos", pagamento)).StatusCode);

        var plano = new Plano(Guid.NewGuid(), Guid.NewGuid(), VersaoEsperada: 0, 5000, 25, 750, 15.5m, "Teste");
        (await cliente.PostAsJsonAsync(RotaPlanejamento, plano)).EnsureSuccessStatusCode();
        (await cliente.PostAsJsonAsync(RotaPlanejamento, plano with {
            Percentual = 15.50m
        })).EnsureSuccessStatusCode();

        var cartao = new DadosCartao(Guid.NewGuid(), Guid.NewGuid(), VersaoEsperada: 0, "Teste", Arquivado: false, LimiteCentavos: 250);
        (await cliente.PostAsJsonAsync(RotaCartoes, cartao)).EnsureSuccessStatusCode();

        var fixo = new DadosFixo(Guid.NewGuid(), pagamento.Fixo, VersaoEsperada: 0, "Teste", "Geral", 31, 77, pagamento.Competencia);
        (await cliente.PostAsJsonAsync(RotaFixos, fixo)).EnsureSuccessStatusCode();

        var parcela = pagamento with {
            Meio = Lancamento.MeioCartao,
            Cartao = cartao.Id
        };
        (await cliente.PostAsJsonAsync(RotaFixos + "/pagamentos", parcela)).EnsureSuccessStatusCode();

        var alteracao = fixo with {
            Chave = Guid.NewGuid(),
            VersaoEsperada = 1,
            Inicio = fixo.Inicio.AddMonths(1),
            Centavos = 21
        };

        var respostasConcorrentes = await Task.WhenAll(
            cliente.PostAsJsonAsync(RotaFixos, alteracao),
            cliente.PostAsJsonAsync(RotaFixos, alteracao with {
                Chave = Guid.NewGuid(),
                Centavos = 22
            }));
        Assert.Equal(new[] { 200, 412 }, respostasConcorrentes.Select(resposta => (int)resposta.StatusCode).Order());

        var arquivar = cartao with {
            Chave = Guid.NewGuid(),
            VersaoEsperada = 1,
            Arquivado = true
        };
        (await cliente.PostAsJsonAsync(RotaCartoes, arquivar)).EnsureSuccessStatusCode();

        // Reenvio idempotente do pagamento anterior continua aceito mesmo após o cartão ser arquivado.
        (await cliente.PostAsJsonAsync(RotaFixos + "/pagamentos", parcela)).EnsureSuccessStatusCode();

        var proximaParcela = parcela with {
            Chave = Guid.NewGuid(),
            Id = Guid.NewGuid(),
            VersaoEsperada = 2,
            Competencia = alteracao.Inicio
        };
        Assert.Equal(422, (int)(await cliente.PostAsJsonAsync(RotaFixos + "/pagamentos", proximaParcela)).StatusCode);

        var respostaCadastros = await cliente.GetAsync("/api/v1/cadastros");
        respostaCadastros.EnsureSuccessStatusCode();
        var cadastros = await respostaCadastros.Content.ReadFromJsonAsync<CadastrosConta>();
        Assert.True(Assert.Single(cadastros!.Cartoes).Arquivado);
        Assert.Equal(2, cadastros.Condicoes.Count);
        Assert.Equal(15.5m, cadastros.Planejamento!.Percentual);

        cliente.DefaultRequestHeaders.IfNoneMatch.Add(respostaCadastros.Headers.ETag!);
        Assert.Equal(HttpStatusCode.NotModified, (await cliente.GetAsync("/api/v1/cadastros")).StatusCode);
        cliente.DefaultRequestHeaders.IfNoneMatch.Clear();

        var historico = await cliente.GetFromJsonAsync<Historico>(RotaTransacoes);
        Assert.Equal(cadastros.Revisao, historico!.Revisao);
        Assert.Equal(77, Assert.Single(historico.Itens, item => item.Fixo == fixo.Id).Centavos);
    }

    private WebApplicationFactory<Program> CriarHostFinanceiro(ContextoHttpDeTeste contexto) =>
        contexto.CriarHost(configurar: host =>
            host.ConfigureServices(servicos => servicos.AddSingleton(banco.App)));

    private static HttpClient CriarClienteHttps(WebApplicationFactory<Program> host) =>
        host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost")
        });
}
