using System.Diagnostics;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using Cash.Api.Authentication;
using Cash.Application.Contracts.Autenticacao;
using Cash.Infrastructure.Repositories;
using Cash.Infrastructure.Services;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.AspNetCore.DataProtection;
using Npgsql;
using Xunit;
using Xunit.Abstractions;

namespace Cash.IntegrationTests.Autenticacao;

/// <summary>
/// Prova a coordenação de rotação de refresh token de sessões Web entre processos/réplicas,
/// persistência de chaves Data Protection, corrida com logout e falhas após rotação.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class RotacaoSessaoWebTests(BancoDeTestesFixture banco, ITestOutputHelper saida)
{
    private const string MarcadorReplicaVerificada = "REPLICA_VERIFICADA";

    private sealed class ProtecaoComFalhaNaCifragem(ICredencialProtector interna) : ICredencialProtector
    {
        public string Abrir(Guid sessao, byte[] valor) => interna.Abrir(sessao, valor);

        public byte[] Cifrar(Guid sessao, string valor)
        {
            Assert.Equal("renovado", valor);
            throw new CryptographicException("Falha simulada antes de persistir a nova credencial.");
        }
    }

    private sealed class ProvedorControladoStub(Identidade identidade) : IIdentidadeProvider
    {
        public TaskCompletionSource Inicio { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public TaskCompletionSource Continuar { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<Credencial?> EntrarComCodigoPkceAsync(string codigoAutorizacao, string verificadorPkce, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public Task<Credencial?> EntrarComIdTokenGoogleAsync(string idToken, string nonce, CancellationToken cancellationToken) =>
            throw new NotSupportedException();

        public async Task<Credencial?> RenovarAsync(string tokenRenovacao, CancellationToken cancellationToken)
        {
            Assert.Equal("sintetico", tokenRenovacao);
            Inicio.SetResult();
            await Continuar.Task.WaitAsync(TimeSpan.FromSeconds(45), cancellationToken);
            return new Credencial(identidade, "renovado");
        }
    }

    [Fact]
    public async Task RotacaoWeb_DeveSerializarEntreProcessosEProtegerContraFalhaLogoutEPerdaAsync()
    {
        if (Environment.GetEnvironmentVariable("CASH_REPLICA") is string dadosReplica)
        {
            var conexaoReplica = Environment.GetEnvironmentVariable("CASH_TEST_DB")
                ?? throw new InvalidOperationException("Informe CASH_TEST_DB para a réplica de teste.");
            await VerificarBloqueioNaReplicaAsync(conexaoReplica, dadosReplica);
            saida.WriteLine(MarcadorReplicaVerificada);
            return;
        }

        var diretorioChaves = Directory.CreateTempSubdirectory("cash-chaves-");
        using var rsa = RSA.Create(2048);
        var pedidoCertificado = new CertificateRequest("CN=teste", rsa, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        using var certificado = pedidoCertificado.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(1));

        DataProtectionCredencialProtector CriarProtecaoPersistente() => new(
            DataProtectionProvider.Create(
                diretorioChaves,
                config => config
                    .SetApplicationName("teste")
                    .ProtectKeysWithCertificate(certificado)
                    .UnprotectKeysWithAnyCertificate(certificado)));

        try
        {
            await using var fonteReplica = banco.CriarNovaFonteApp();
            var usuario = Guid.NewGuid();

            foreach (var cenario in new[] { "sucesso", "antes-do-commit", "logout", "perda" })
            {
                var identidade = new Identidade(usuario, Guid.NewGuid());
                await banco.InserirSessaoAuthAsync(identidade);

                var provedor = new ProvedorControladoStub(identidade);
                var primeiraInstancia = new SessaoWebService(banco.App, CriarProtecaoPersistente(), provedor);
                var cookie = await primeiraInstancia.AbrirAsync(new Credencial(identidade, "sintetico"), default);
                Assert.NotNull(cookie);

                var hashCookie = SHA256.HashData(Encoding.UTF8.GetBytes(cookie));
                var sessoes = new SessaoRepository(fonteReplica);
                Assert.Equal(identidade, await sessoes.ConsultarPorHashCookieAsync(hashCookie, default));

                ICredencialProtector protecaoSegundaInstancia = CriarProtecaoPersistente();
                if (cenario == "antes-do-commit")
                {
                    protecaoSegundaInstancia = new ProtecaoComFalhaNaCifragem(protecaoSegundaInstancia);
                }

                var segundaInstancia = new SessaoWebService(fonteReplica, protecaoSegundaInstancia, provedor);
                var renovacaoEmAndamento = segundaInstancia.RenovarAsync(identidade, default);
                await provedor.Inicio.Task.WaitAsync(TimeSpan.FromSeconds(10));

                if (cenario == "sucesso")
                {
                    await DisputarEmOutroProcessoAsync(identidade, banco.ConexaoApp);
                }
                else
                {
                    Assert.False(await primeiraInstancia.RenovarAsync(identidade, default));
                }

                if (cenario == "logout")
                {
                    await sessoes.RevogarAsync(identidade, todas: true, default);
                }

                if (cenario == "perda")
                {
                    provedor.Continuar.SetException(new HttpRequestException());
                }
                else
                {
                    provedor.Continuar.SetResult();
                }

                var renovou = await renovacaoEmAndamento;
                Assert.Equal(cenario == "sucesso", renovou);
                Assert.Equal(
                    cenario == "sucesso" ? identidade : null,
                    await sessoes.ConsultarPorHashCookieAsync(hashCookie, default));

                if (cenario != "sucesso")
                {
                    await VerificarBloqueioNaReplicaAsync(banco.ConexaoApp, $"{identidade.Usuario}:{identidade.Sessao}");
                }
            }
        }
        finally
        {
            diretorioChaves.Delete(recursive: true);
        }
    }

    private static async Task DisputarEmOutroProcessoAsync(Identidade identidade, string conexaoApp)
    {
        var filtro = $"{typeof(RotacaoSessaoWebTests).FullName}.{nameof(RotacaoWeb_DeveSerializarEntreProcessosEProtegerContraFalhaLogoutEPerdaAsync)}";
        var inicio = new ProcessStartInfo("dotnet") {
            UseShellExecute = false,
            RedirectStandardOutput = true
        };
        inicio.ArgumentList.Add("vstest");
        inicio.ArgumentList.Add("--Logger:console;verbosity=detailed");
        inicio.ArgumentList.Add(typeof(RotacaoSessaoWebTests).Assembly.Location);
        inicio.ArgumentList.Add($"--TestCaseFilter:FullyQualifiedName={filtro}");
        inicio.Environment["CASH_TEST_DB"] = conexaoApp;
        inicio.Environment["CASH_REPLICA"] = $"{identidade.Usuario}:{identidade.Sessao}";

        using var processo = Process.Start(inicio)!;
        var saidaProcesso = await processo.StandardOutput.ReadToEndAsync();
        await processo.WaitForExitAsync();

        Assert.Equal(0, processo.ExitCode);
        Assert.Contains(MarcadorReplicaVerificada, saidaProcesso);
    }

    private static async Task VerificarBloqueioNaReplicaAsync(string conexaoApp, string dados)
    {
        var partes = dados.Split(':');
        var identidade = new Identidade(Guid.Parse(partes[0]), Guid.Parse(partes[1]));

        await using var fonte = NpgsqlDataSource.Create(conexaoApp);
        var provedor = new ProvedorControladoStub(identidade);
        var replica = new SessaoWebService(
            fonte,
            new DataProtectionCredencialProtector(new EphemeralDataProtectionProvider()),
            provedor);

        Assert.False(await replica.RenovarAsync(identidade, default));
        Assert.False(provedor.Inicio.Task.IsCompleted);
    }
}
