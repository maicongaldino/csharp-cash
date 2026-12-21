using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using Cash.Api.Authentication;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using Xunit;

namespace Cash.IntegrationTests.Autenticacao;

/// <summary>
/// Testa políticas HTTP de entrada híbrida: duração assinada de JWT, validação no provedor,
/// rejeição de credenciais ambíguas, erro 503 em indisponibilidade e exigência de proxy e antiforgery na Web.
/// </summary>
public sealed class EntradaHttpTests
{
    private const string RotaSessao = "/api/sessao/";

    private sealed class RespostaTokenStub(string token) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) {
                Content = JsonContent.Create(new { access_token = token, refresh_token = "sintetico" })
            });
    }

    [Theory]
    [InlineData(71, 0, HttpStatusCode.OK)]
    [InlineData(180, 0, HttpStatusCode.Unauthorized)]
    [InlineData(-71, 1, HttpStatusCode.Unauthorized)]
    public async Task Bearer_DuracaoAssinadaDeveIndependerDoRelogioLocalAsync(
        int diferencaSegundos,
        int duracaoExtraSegundos,
        HttpStatusCode statusEsperado)
    {
        using var contexto = new ContextoHttpDeTeste();
        await using var host = contexto.CriarHost();
        using var cliente = host.CreateClient();

        var token = contexto.GerarTokenBearer(
            minutosValidade: 60,
            diferencaEmissaoSegundos: diferencaSegundos,
            duracaoExtraSegundos: duracaoExtraSegundos);
        cliente.DefaultRequestHeaders.Authorization = new("Bearer", token);

        var resposta = await cliente.GetAsync(RotaSessao);

        Assert.Equal(statusEsperado, resposta.StatusCode);
    }

    [Fact]
    public async Task SupabaseAuthProvider_LoginERenovacaoDevemRespeitarValidadeDoBearerAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        await using var host = contexto.CriarHost();
        var configuracao = host.Services.GetRequiredService<IConfiguration>();
        var opcoesJwt = host.Services.GetRequiredService<IOptionsMonitor<JwtBearerOptions>>();

        foreach (var minutos in new[] { 5, 120, -2 })
        {
            using var http = new HttpClient(new RespostaTokenStub(contexto.GerarTokenBearer(minutosValidade: minutos)));
            var provider = new SupabaseAuthProvider(http, configuracao, opcoesJwt);

            var login = await provider.EntrarAsync("teste@example.invalid", "sintetica", default);
            var renovacao = await provider.RenovarAsync("anterior", default);

            var esperado = minutos == 5 ? contexto.Pessoa : null;
            Assert.Equal(esperado, login?.Identidade);
            Assert.Equal(esperado, renovacao?.Identidade);
        }
    }

    [Fact]
    public async Task Bearer_DeveRejeitarOutroAmbienteTokenInvalidoECredenciaisMistasAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        using var outraChaveRsa = RSA.Create(2048);
        await using var host = contexto.CriarHost();
        using var cliente = host.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(RotaSessao)).StatusCode);

        string[] tokensInvalidos =
        [
            "invalido",
            contexto.GerarTokenBearer(emissor: "https://outro.invalid"),
            contexto.GerarTokenBearer(minutosValidade: -2),
            contexto.GerarTokenBearer(minutosValidade: 120),
            contexto.GerarTokenBearer(audiencia: "outra"),
            contexto.GerarTokenBearer(chave: new RsaSecurityKey(outraChaveRsa))
        ];

        foreach (var token in tokensInvalidos)
        {
            cliente.DefaultRequestHeaders.Authorization = new("Bearer", token);
            Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(RotaSessao)).StatusCode);
        }

        cliente.DefaultRequestHeaders.Authorization = new("Bearer", contexto.GerarTokenBearer());
        Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync(RotaSessao)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(RotaSessao + "?access_token=invalido")).StatusCode);

        cliente.DefaultRequestHeaders.Add("Cookie", $"{PoliticaDeEntrada.CookieSessao}={contexto.CookieOpaco}");
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);
        Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(RotaSessao)).StatusCode);

        cliente.DefaultRequestHeaders.Authorization = new("Bearer", "invalido");
        Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(RotaSessao)).StatusCode);
    }

    [Fact]
    public async Task MiddlewareEntrada_QuandoEstadoDeSessaoEstaIndisponivel_DeveRetornar503Async()
    {
        using var contexto = new ContextoHttpDeTeste();
        await using var host = contexto.CriarHost(sessaoIndisponivel: true);
        using var cliente = host.CreateClient();
        cliente.DefaultRequestHeaders.Authorization = new("Bearer", contexto.GerarTokenBearer());

        var resposta = await cliente.GetAsync(RotaSessao);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, resposta.StatusCode);
    }

    [Fact]
    public async Task Web_DeveExigirProvaDeProxyEAntiforgeryNoLogoutAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        await using var host = contexto.CriarHost();
        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost")
        });

        cliente.DefaultRequestHeaders.Add("Cookie", $"{PoliticaDeEntrada.CookieSessao}={contexto.CookieOpaco}");
        Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(RotaSessao)).StatusCode);

        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);
        var consulta = await cliente.GetAsync(RotaSessao);
        var texto = await consulta.Content.ReadAsStringAsync();
        Assert.True(consulta.IsSuccessStatusCode, texto.Split('\n')[0]);

        var corpoSessao = JsonSerializer.Deserialize<JsonElement>(texto);
        var pedidoSaida = new {
            todas = false
        };

        Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsJsonAsync(RotaSessao + "sair", pedidoSaida)).StatusCode);

        cliente.DefaultRequestHeaders.Add("X-XSRF-TOKEN", corpoSessao.GetProperty("antiforgery").GetString());
        Assert.Equal(HttpStatusCode.NoContent, (await cliente.PostAsJsonAsync(RotaSessao + "sair", pedidoSaida)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(RotaSessao)).StatusCode);
    }
}
