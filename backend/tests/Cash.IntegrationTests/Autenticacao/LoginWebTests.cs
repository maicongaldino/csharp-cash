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
