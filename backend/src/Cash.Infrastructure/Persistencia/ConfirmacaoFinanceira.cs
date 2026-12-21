using System.Security.Cryptography;
using System.Text.Json;
using Cash.Application;
using Cash.Domain;
using Npgsql;

namespace Cash.Infrastructure;

/// <summary>Confirma a alteração, a revisão, o recibo e o aviso em uma única transação por conta.</summary>
public sealed class ConfirmacaoFinanceira(TransacaoDoUsuario transacao, Outbox.SinalDeDespacho? sinal = null)
{
  /// <summary>Retorna o recibo anterior em reenvios idênticos e rejeita o reúso da chave com outro conteúdo.</summary>
  internal async Task<Recibo> ExecutarAsync<T>(Identidade pessoa, Guid chave, T comando,
    Func<NpgsqlConnection, CancellationToken, Task<(Guid Id, long Versao)>> aplicar, CancellationToken ct)
  {
    if (chave == Guid.Empty) throw new RegraInvalida();
    var hash = SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new { Operacao = typeof(T).Name, comando }));
    var resultado = await transacao.ExecutarAsync(pessoa, async (conexao, token) =>
    {
      // Serializar também a primeira escrita, sem consumir revisão no replay.
      await using var trava = new NpgsqlCommand(
        "SELECT pg_advisory_xact_lock(hashtextextended(financeiro.usuario()::text,0))", conexao);
      await trava.ExecuteNonQueryAsync(token);
      var anterior = await ConsultarAsync(conexao, chave, hash, token);
      if (anterior != null) return anterior;

      var alteracao = await aplicar(conexao, token);
      var revisao = await RevisaoDaConta.AvancarAsync(conexao, token);
      await using var confirmar = new NpgsqlCommand("""
        WITH recibo AS (
          INSERT INTO financeiro.recibos(chave,conteudo,id,versao,revisao)
          VALUES ($1,$2,$3,$4,$5) RETURNING revisao
        )
        INSERT INTO financeiro.outbox(geracao,revisao)
        SELECT r.geracao,r.revisao FROM financeiro.revisoes r JOIN recibo USING(revisao)
        """, conexao);
      confirmar.Parameters.AddWithValue(chave);
      confirmar.Parameters.AddWithValue(hash);
      confirmar.Parameters.AddWithValue(alteracao.Id);
      confirmar.Parameters.AddWithValue(alteracao.Versao);
      confirmar.Parameters.AddWithValue(revisao);
      if (await confirmar.ExecuteNonQueryAsync(token) != 1) throw new Conflito();
      return new Recibo(alteracao.Id, alteracao.Versao, revisao);
    }, ct);
    sinal?.Acordar();
    return resultado;
  }

  private static async Task<Recibo?> ConsultarAsync(NpgsqlConnection conexao, Guid chave,
    byte[] hash, CancellationToken ct)
  {
    await using var cmd = new NpgsqlCommand(
      "SELECT conteudo,id,versao,revisao FROM financeiro.recibos WHERE chave=$1", conexao);
    cmd.Parameters.AddWithValue(chave);
    await using var leitor = await cmd.ExecuteReaderAsync(ct);
    if (!await leitor.ReadAsync(ct)) return null;
    if (!hash.SequenceEqual(leitor.GetFieldValue<byte[]>(0))) throw new Conflito();
    return new(leitor.GetGuid(1), leitor.GetInt64(2), leitor.GetInt64(3));
  }
}
