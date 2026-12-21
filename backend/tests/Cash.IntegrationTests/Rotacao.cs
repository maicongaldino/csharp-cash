using System.Diagnostics;
using Cash.Api;
using Cash.Application;
using Cash.Infrastructure;
using Microsoft.AspNetCore.DataProtection;
using Npgsql;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using Xunit;

public class Rotacao
{
  private sealed class FalhaAposRotacao(IProtecaoCredencial protecao) : IProtecaoCredencial
  {
    public string Abrir(Guid sessao, byte[] valor) => protecao.Abrir(sessao, valor);

    public byte[] Cifrar(Guid sessao, string valor)
    {
      Assert.Equal("renovado", valor);
      throw new CryptographicException("Falha simulada antes de persistir a nova credencial.");
    }
  }

  private sealed class ProvedorTeste(Identidade id) : IProvedorIdentidade
  {
    public TaskCompletionSource Inicio { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
    public TaskCompletionSource Continuar { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
    public Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken ct) => throw new NotSupportedException();
    public async Task<Credencial?> RenovarAsync(string token, CancellationToken ct)
    {
      Assert.Equal("sintetico", token);
      Inicio.SetResult();
      await Continuar.Task.WaitAsync(TimeSpan.FromSeconds(45), ct);
      return new(id, "renovado");
    }
  }

  private static async Task DisputarEmOutroProcessoAsync(Identidade id, string conexao)
  {
    var inicio = new ProcessStartInfo("dotnet") { UseShellExecute = false, RedirectStandardOutput = true };
    inicio.ArgumentList.Add("vstest");
    inicio.ArgumentList.Add("--Logger:console;verbosity=detailed");
    inicio.ArgumentList.Add(typeof(Rotacao).Assembly.Location);
    inicio.ArgumentList.Add("--TestCaseFilter:FullyQualifiedName=SessoesTests.RevogacaoEIsolamento");
    inicio.Environment["CASH_TEST_DB"] = conexao;
    inicio.Environment["CASH_REPLICA"] = id.Usuario + ":" + id.Sessao;
    using var processo = Process.Start(inicio)!;
    var saida = await processo.StandardOutput.ReadToEndAsync();
    await processo.WaitForExitAsync();
    Assert.Equal(0, processo.ExitCode);
    Assert.Contains("REPLICA_VERIFICADA", saida);
  }

  public static async Task VerificarReplicaAsync(string conexao, string dados)
  {
    var partes = dados.Split(':');
    var id = new Identidade(Guid.Parse(partes[0]), Guid.Parse(partes[1]));
    await using var fonte = NpgsqlDataSource.Create(conexao);
    var provedor = new ProvedorTeste(id);
    var replica = new RegistroSessaoWeb(fonte, new Protecao(new EphemeralDataProtectionProvider()), provedor);
    Assert.False(await replica.RenovarAsync(id, default));
    Assert.False(provedor.Inicio.Task.IsCompleted);
  }

  public static async Task VerificarAsync(NpgsqlDataSource admin, NpgsqlDataSource app, string conexao)
  {
    var pasta = Directory.CreateTempSubdirectory("cash-chaves-");
    using var rsa = RSA.Create(2048);
    var pedido = new CertificateRequest("CN=teste", rsa, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
    using var cert = pedido.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(1));
    Protecao Reiniciar() => new(DataProtectionProvider.Create(pasta, c => c.SetApplicationName("teste")
      .ProtectKeysWithCertificate(cert).UnprotectKeysWithAnyCertificate(cert)));
    try
    {
      await using var replica = NpgsqlDataSource.Create(conexao);
      var usuario = Guid.NewGuid();
      foreach (var caso in new[] { "sucesso", "antes-do-commit", "logout", "perda" })
      {
        var id = new Identidade(usuario, Guid.NewGuid());
        await using var inserir = admin.CreateCommand("INSERT INTO auth.sessions(id,user_id) VALUES ($1,$2)");
        inserir.Parameters.AddWithValue(id.Sessao);
        inserir.Parameters.AddWithValue(id.Usuario);
        await inserir.ExecuteNonQueryAsync();
        var provedor = new ProvedorTeste(id);
        var primeira = new RegistroSessaoWeb(app, Reiniciar(), provedor);
        var cookie = await primeira.AbrirAsync(new(id, "sintetico"), default);
        Assert.NotNull(cookie);
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(cookie));
        var sessoes = new Sessoes(replica);
        Assert.Equal(id, await sessoes.ConsultarAsync(null, hash, default));
        IProtecaoCredencial protecao = Reiniciar();
        if (caso == "antes-do-commit") protecao = new FalhaAposRotacao(protecao);
        var segunda = new RegistroSessaoWeb(replica, protecao, provedor);
        var tarefa = segunda.RenovarAsync(id, default);
        await provedor.Inicio.Task.WaitAsync(TimeSpan.FromSeconds(10));
        if (caso == "sucesso")
          await DisputarEmOutroProcessoAsync(id, conexao);
        else Assert.False(await primeira.RenovarAsync(id, default));
        if (caso == "logout") await sessoes.RevogarAsync(id, true, default);
        if (caso == "perda") provedor.Continuar.SetException(new HttpRequestException());
        else provedor.Continuar.SetResult();
        Assert.Equal(caso == "sucesso", await tarefa);
        Assert.Equal(caso == "sucesso" ? id : null, await sessoes.ConsultarAsync(null, hash, default));
        if (caso != "sucesso")
          await VerificarReplicaAsync(conexao, id.Usuario + ":" + id.Sessao);
      }
    }
    finally { pasta.Delete(true); }
  }
}
