using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text.Json;
using Cash.Api.Authentication;
using Cash.Api.Hubs;
using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Transacoes.UseCases.Registrar;
using Cash.Domain.Entities;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Xunit;

namespace Cash.IntegrationTests.Infraestrutura;

/// <summary>
/// Valida critérios operacionais locais da CASH-0104: rotação sem downtime da prova de proxy,
/// rotação de certificado X.509 de Data Protection em volume durável, restrição de transportes
/// na negociação SignalR e ausência de segredos ou dados financeiros nos logs do servidor.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class SegurancaOperacionalTests(BancoDeTestesFixture banco)
{
    private const string OrigemWebPermitida = "https://homologacao.cash.invalid";

    private sealed class ProvedorLoginStub(Identidade identidade, string refreshToken) : IIdentidadeProvider
    {
        public Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken cancellationToken) =>
            Task.FromResult<Credencial?>(new Credencial(identidade, refreshToken));

        public Task<Credencial?> EntrarComCodigoPkceAsync(string codigoAutorizacao, string verificadorPkce, CancellationToken cancellationToken) =>
            Task.FromResult<Credencial?>(new Credencial(identidade, refreshToken));

        public Task<Credencial?> EntrarComIdTokenGoogleAsync(string idToken, string nonce, CancellationToken cancellationToken) =>
            Task.FromResult<Credencial?>(new Credencial(identidade, refreshToken));

        public Task<Credencial?> RenovarAsync(string tokenRenovacao, CancellationToken cancellationToken) =>
            Task.FromResult<Credencial?>(new Credencial(identidade, refreshToken));
    }

    private sealed class ColetorLogsProvider : ILoggerProvider
    {
        public ConcurrentBag<string> Mensagens { get; } = [];

        public ILogger CreateLogger(string categoryName) => new ColetorLogger(Mensagens);

        public void Dispose()
        {
        }

        private sealed class ColetorLogger(ConcurrentBag<string> destino) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

            public bool IsEnabled(LogLevel logLevel) => true;

            public void Log<TState>(
                LogLevel logLevel,
                EventId eventId,
                TState state,
                Exception? exception,
                Func<TState, Exception?, string> formatter)
            {
                destino.Add(formatter(state, exception));
                if (exception is not null)
                {
                    destino.Add(exception.ToString());
                }
            }
        }
    }

    [Fact]
    public async Task RotacaoProxy_DeveAceitarSegredoAtualEAnteriorRejeitarForjadoEManterBearerFuncionalAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        var segredoAtual = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        var segredoAnterior = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));

        await using var host = contexto.CriarHost(configurar: builder =>
        {
            builder.UseSetting("Auth:Proxy", segredoAtual);
            builder.UseSetting("Auth:ProxyAnterior", segredoAnterior);
        });

        using var clienteWeb = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost")
        });
        clienteWeb.DefaultRequestHeaders.Add("Cookie", $"{PoliticaDeEntrada.CookieSessao}={contexto.CookieOpaco}");

        // Cookie direto sem prova de proxy deve ser rejeitado.
        var semProxy = await clienteWeb.GetAsync("/api/sessao/");
        Assert.Equal(HttpStatusCode.Unauthorized, semProxy.StatusCode);
        Assert.Equal("no-store", semProxy.Headers.CacheControl?.ToString());

        // Prova forjada ou curta deve ser rejeitada.
        clienteWeb.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, "segredo-forjado-invalido-0123456789");
        Assert.Equal(HttpStatusCode.Unauthorized, (await clienteWeb.GetAsync("/api/sessao/")).StatusCode);

        // Durante a janela de rotação, tanto o segredo anterior quanto o atual são aceitos.
        clienteWeb.DefaultRequestHeaders.Remove(PoliticaDeEntrada.CabecalhoProxy);
        clienteWeb.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, segredoAnterior);
        Assert.Equal(HttpStatusCode.OK, (await clienteWeb.GetAsync("/api/sessao/")).StatusCode);

        clienteWeb.DefaultRequestHeaders.Remove(PoliticaDeEntrada.CabecalhoProxy);
        clienteWeb.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, segredoAtual);
        Assert.Equal(HttpStatusCode.OK, (await clienteWeb.GetAsync("/api/sessao/")).StatusCode);

        // Bearer mobile válido continua operando diretamente sem cabeçalho de proxy Web.
        using var clienteMobile = host.CreateClient();
        clienteMobile.DefaultRequestHeaders.Authorization = new("Bearer", contexto.GerarTokenBearer());
        Assert.Equal(HttpStatusCode.OK, (await clienteMobile.GetAsync("/api/sessao/")).StatusCode);
    }

    [Fact]
    public async Task RotacaoCertificadoDataProtection_DeveManterLeituraComCertificadoAnteriorEBloquearAposRetiradaAsync()
    {
        var diretorioTemp = Path.Combine(Path.GetTempPath(), "cash-dp-rotacao-" + Guid.NewGuid().ToString("N"));
        var pastaChaves = Path.Combine(diretorioTemp, "chaves");
        Directory.CreateDirectory(pastaChaves);

        try
        {
            var (certA, chaveA) = GerarCertificadoPem(diretorioTemp, "cert-a");
            var (certB, chaveB) = GerarCertificadoPem(diretorioTemp, "cert-b");
            var sessaoId = Guid.NewGuid();
            const string credencialOriginal = "refresh-token-sintetico-rotacao";
            byte[] cifradoComA;

            // Fase 1: proteção inicial com Certificado A em volume persistente.
            await using (var hostA = CriarHostComCertificados(pastaChaves, certA, chaveA))
            {
                var protetor = hostA.Services.GetRequiredService<ICredencialProtector>();
                cifradoComA = protetor.Cifrar(sessaoId, credencialOriginal);
            }

            // Fase 2: rotação ativa com Certificado B (atual) + Certificado A (anterior para leitura).
            await using (var hostRotacao = CriarHostComCertificados(pastaChaves, certB, chaveB, certA, chaveA))
            {
                var protetor = hostRotacao.Services.GetRequiredService<ICredencialProtector>();
                Assert.Equal(credencialOriginal, protetor.Abrir(sessaoId, cifradoComA));
            }

            // Fase 3: após retirada do Certificado A, a chave antiga não pode ser decifrada com apenas B.
            await using (var hostSomenteB = CriarHostComCertificados(pastaChaves, certB, chaveB))
            {
                var protetor = hostSomenteB.Services.GetRequiredService<ICredencialProtector>();
                Assert.ThrowsAny<CryptographicException>(() => protetor.Abrir(sessaoId, cifradoComA));
            }
        }
        finally
        {
            if (Directory.Exists(diretorioTemp))
            {
                Directory.Delete(diretorioTemp, recursive: true);
            }
        }
    }

    [Fact]
    public async Task DataProtectionNoPostgres_DeveSobreviverAReinicioSemVolumeLocalAsync()
    {
        var diretorioTemp = Path.Combine(Path.GetTempPath(), "cash-dp-pg-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(diretorioTemp);

        try
        {
            var (cert, chave) = GerarCertificadoPem(diretorioTemp, "pg");
            var sessaoId = Guid.NewGuid();
            const string credencialOriginal = "refresh-stateless-postgres-cash0104";

            byte[] cifrado;
            await using (var hostInicial = CriarHostComCertificados(null, cert, chave))
            {
                var protetor = hostInicial.Services.GetRequiredService<ICredencialProtector>();
                cifrado = protetor.Cifrar(sessaoId, credencialOriginal);
            }

            // Novo host sem volume em disco deve recuperar a chave cifrada de privado.chaves_protecao_dados.
            await using (var hostReiniciado = CriarHostComCertificados(null, cert, chave))
            {
                var protetor = hostReiniciado.Services.GetRequiredService<ICredencialProtector>();
                Assert.Equal(credencialOriginal, protetor.Abrir(sessaoId, cifrado));
            }
        }
        finally
        {
            if (Directory.Exists(diretorioTemp))
            {
                Directory.Delete(diretorioTemp, recursive: true);
            }
        }
    }

    [Fact]
    public async Task LogsOperacionais_NaoDevemExporCredenciaisCookiesTokensOuDadosFinanceirosAsync()
    {
        var identidade = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        await banco.InserirSessaoAuthAsync(identidade);

        using var contexto = new ContextoHttpDeTeste();
        var coletor = new ColetorLogsProvider();
        const string senhaSentinela = "Senha-Secreta-Cash0104!";
        const string refreshSentinela = "refresh-secreto-cash0104";
        const string descricaoSentinela = "DESCRICAO-FINANCEIRA-SENTINELA-991";

        await using var host = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("Auth:Proxy", contexto.ProvaProxy);
            builder.UseSetting("Auth:OrigemWeb", OrigemWebPermitida);
            builder.ConfigureLogging(logs => logs.AddProvider(coletor));
            builder.ConfigureServices(servicos =>
            {
                servicos.AddDataProtection().UseEphemeralDataProtectionProvider();
                servicos.AddSingleton(banco.App);
                servicos.AddSingleton<IIdentidadeProvider>(new ProvedorLoginStub(identidade, refreshSentinela));
            });
        });

        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost")
        });
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);

        var csrfResposta = await cliente.GetAsync("/auth/csrf");
        Assert.Equal(HttpStatusCode.NoContent, csrfResposta.StatusCode);
        var cookieCsrf = csrfResposta.Headers
            .GetValues("Set-Cookie")
            .Single(valor => valor.StartsWith("XSRF-TOKEN=", StringComparison.Ordinal));
        var tokenCsrfPre = cookieCsrf.Split(';')[0].Split('=')[1];
        cliente.DefaultRequestHeaders.Add("X-XSRF-TOKEN", tokenCsrfPre);

        var login = await cliente.PostAsJsonAsync("/auth/entrar", new {
            email = "auditoria@example.invalid",
            senha = senhaSentinela
        });
        Assert.Equal(HttpStatusCode.NoContent, login.StatusCode);

        var cookieSessao = login.Headers
            .GetValues("Set-Cookie")
            .Single(valor => valor.StartsWith($"{PoliticaDeEntrada.CookieSessao}=", StringComparison.Ordinal))
            .Split(';')[0]
            .Split('=')[1];

        var sessaoResposta = await cliente.GetFromJsonAsync<JsonElement>("/api/sessao/");
        var csrfPos = sessaoResposta.GetProperty("antiforgery").GetString()!;
        cliente.DefaultRequestHeaders.Remove("X-XSRF-TOKEN");
        cliente.DefaultRequestHeaders.Add("X-XSRF-TOKEN", csrfPos);

        var registro = await cliente.PostAsJsonAsync(
            "/api/v1/transacoes",
            new NovaTransacao(
                Guid.NewGuid(),
                Guid.NewGuid(),
                0,
                Lancamento.TipoDespesa,
                descricaoSentinela,
                "Casa",
                4321,
                Lancamento.MeioPix));
        Assert.Equal(HttpStatusCode.OK, registro.StatusCode);

        var logsCombinados = string.Join('\n', coletor.Mensagens);
        foreach (var segredo in new[] { contexto.ProvaProxy, cookieSessao, senhaSentinela, refreshSentinela, descricaoSentinela })
        {
            Assert.DoesNotContain(segredo, logsCombinados, StringComparison.Ordinal);
        }
    }

    [Fact]
    public async Task NegociacaoHub_DeveRestringirOrigemEExporSomenteWebSocketsAsync()
    {
        using var contexto = new ContextoHttpDeTeste();
        await using var host = contexto.CriarHost(configurar: builder =>
            builder.UseSetting("Auth:OrigemWeb", OrigemWebPermitida));

        using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions {
            BaseAddress = new Uri("https://localhost")
        });
        cliente.DefaultRequestHeaders.Add("Cookie", $"{PoliticaDeEntrada.CookieSessao}={contexto.CookieOpaco}");
        cliente.DefaultRequestHeaders.Add(PoliticaDeEntrada.CabecalhoProxy, contexto.ProvaProxy);

        // Origem externa bloqueada na negociação do hub.
        using (var requisicaoExterna = new HttpRequestMessage(HttpMethod.Post, AvisosHub.Caminho + "/negotiate?negotiateVersion=1"))
        {
            requisicaoExterna.Headers.Add("Origin", "https://origem-indevida.invalid");
            var respostaExterna = await cliente.SendAsync(requisicaoExterna);
            Assert.Equal(HttpStatusCode.Forbidden, respostaExterna.StatusCode);
        }

        // Origem Web permitida negocia apenas WebSockets, sem SSE nem LongPolling.
        using var requisicaoPermitida = new HttpRequestMessage(HttpMethod.Post, AvisosHub.Caminho + "/negotiate?negotiateVersion=1");
        requisicaoPermitida.Headers.Add("Origin", OrigemWebPermitida);
        var respostaPermitida = await cliente.SendAsync(requisicaoPermitida);

        Assert.Equal(HttpStatusCode.OK, respostaPermitida.StatusCode);
        Assert.Equal("no-store", respostaPermitida.Headers.CacheControl?.ToString());

        var payload = await respostaPermitida.Content.ReadFromJsonAsync<JsonElement>();
        var transportes = payload
            .GetProperty("availableTransports")
            .EnumerateArray()
            .Select(item => item.GetProperty("transport").GetString()!)
            .ToArray();

        Assert.Equal(["WebSockets"], transportes);
    }

    private WebApplicationFactory<Program> CriarHostComCertificados(
        string? pastaChaves,
        string certificadoAtual,
        string chaveAtual,
        string? certificadoAnterior = null,
        string? chaveAnterior = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Homologacao");
            builder.UseSetting("ConnectionStrings:Cash", banco.ConexaoApp);
            if (!string.IsNullOrWhiteSpace(pastaChaves))
            {
                builder.UseSetting("Chaves:Pasta", pastaChaves);
            }

            builder.UseSetting("Chaves:Certificado", certificadoAtual);
            builder.UseSetting("Chaves:Privada", chaveAtual);
            if (certificadoAnterior is not null && chaveAnterior is not null)
            {
                builder.UseSetting("Chaves:CertificadoAnterior", certificadoAnterior);
                builder.UseSetting("Chaves:PrivadaAnterior", chaveAnterior);
            }
        });

    private static (string Certificado, string ChavePrivada) GerarCertificadoPem(string pasta, string prefixo)
    {
        using var rsa = RSA.Create(2048);
        var pedido = new CertificateRequest(
            $"CN=cash-{prefixo}",
            rsa,
            HashAlgorithmName.SHA256,
            RSASignaturePadding.Pkcs1);
        using var cert = pedido.CreateSelfSigned(
            DateTimeOffset.UtcNow.AddDays(-1),
            DateTimeOffset.UtcNow.AddDays(30));

        var caminhoCert = Path.Combine(pasta, $"{prefixo}.crt");
        var caminhoChave = Path.Combine(pasta, $"{prefixo}.key");
        File.WriteAllText(caminhoCert, cert.ExportCertificatePem());
        File.WriteAllText(caminhoChave, rsa.ExportPkcs8PrivateKeyPem());
        return (caminhoCert, caminhoChave);
    }
}
