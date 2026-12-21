using Cash.Application;
using Npgsql;
using System.Security.Cryptography;
using System.Text;

namespace Cash.Infrastructure;

/// <summary>Armazena a credencial protegida e coordena a renovação entre instâncias.</summary>
public sealed class RegistroSessaoWeb(NpgsqlDataSource fonte, IProtecaoCredencial protecao, IProvedorIdentidade provedor) : ISessoesWeb
{
  public async Task<string?> AbrirAsync(Credencial credencial, CancellationToken ct)
  {
    var referencia = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    var id = credencial.Identidade;
    await using var cmd = fonte.CreateCommand("""
      INSERT INTO privado.sessoes(id,usuario,referencia,credencial)
      SELECT $1,$2,$3,$4 WHERE privado.ativa($1,$2)
      ON CONFLICT DO NOTHING
      """);
    cmd.Parameters.AddWithValue(id.Sessao);
    cmd.Parameters.AddWithValue(id.Usuario);
    cmd.Parameters.AddWithValue(SHA256.HashData(Encoding.UTF8.GetBytes(referencia)));
    cmd.Parameters.AddWithValue(protecao.Cifrar(id.Sessao, credencial.Renovacao));
    return await cmd.ExecuteNonQueryAsync(ct) == 1 ? referencia : null;
  }

  public async Task<bool> RenovarAsync(Identidade identidade, CancellationToken ct)
  {
    // Consumir antes da chamada externa. Em caso de interrupção, exigir novo login.
    await using var tomar = fonte.CreateCommand("""
      WITH anterior AS (
        SELECT id,credencial FROM privado.sessoes
        WHERE id=$1 AND usuario=$2 AND NOT revogada AND credencial IS NOT NULL
          AND expira>now() AND atividade>now()-interval '30 minutes'
          AND privado.ativa(id,usuario)
        FOR UPDATE
      )
      UPDATE privado.sessoes s SET credencial=null,versao=versao+1
      FROM anterior a WHERE s.id=a.id RETURNING a.credencial,s.versao
      """);
    tomar.Parameters.AddWithValue(identidade.Sessao);
    tomar.Parameters.AddWithValue(identidade.Usuario);
    byte[] dados;
    long versao;
    await using (var leitura = await tomar.ExecuteReaderAsync(ct))
    {
      if (!await leitura.ReadAsync(ct)) return false;
      dados = leitura.GetFieldValue<byte[]>(0);
      versao = leitura.GetInt64(1);
    }
    try
    {
      var nova = await provedor.RenovarAsync(protecao.Abrir(identidade.Sessao, dados), ct);
      if (nova?.Identidade != identidade) return false;
      await using var salvar = fonte.CreateCommand("""
        UPDATE privado.sessoes SET credencial=$3,atividade=now()
        WHERE id=$1 AND versao=$2 AND NOT revogada AND expira>now()
          AND privado.ativa(id,usuario)
        """);
      salvar.Parameters.AddWithValue(identidade.Sessao);
      salvar.Parameters.AddWithValue(versao);
      salvar.Parameters.AddWithValue(protecao.Cifrar(identidade.Sessao, nova.Renovacao));
      return await salvar.ExecuteNonQueryAsync(ct) == 1;
    }
    catch (Exception erro) when (erro is CryptographicException or HttpRequestException or TaskCanceledException)
    {
      return false;
    }
  }
}
