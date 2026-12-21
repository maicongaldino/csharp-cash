using System.Security.Cryptography;
using System.Text.Json;
using Cash.Application;
using Cash.Domain;
using Npgsql;

namespace Cash.Infrastructure;

public sealed partial class RegistroFinanceiro(TransacaoDoUsuario transacao, Outbox.Sinal? sinal = null)
  : IRegistro, ICadastros
{
  private async Task<Recibo> ConfirmarAsync<T>(Identidade pessoa, Guid chave, T comando,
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

  public Task<Recibo> ExecutarAsync<T>(Identidade pessoa, Guid chave, T comando,
    Func<IConsultaFinanceira, CancellationToken, Task<Lancamento>> preparar, CancellationToken ct) =>
    ConfirmarAsync(pessoa, chave, comando, async (conexao, token) =>
    {
      var item = await preparar(new Consulta(conexao), token);
      await using var soma = new NpgsqlCommand(
        "SELECT coalesce(sum(centavos),0)::bigint FROM financeiro.transacoes", conexao);
      item.Validar((long)(await soma.ExecuteScalarAsync(token))!);
      if (item.Cartao is Guid id)
      {
        await using var cartao = new NpgsqlCommand(
          "SELECT arquivado FROM financeiro.cartoes WHERE id=$1 FOR SHARE", conexao);
        cartao.Parameters.AddWithValue(id);
        if (await cartao.ExecuteScalarAsync(token) is not bool arquivado ||
            !new Cartao(arquivado).AceitaNovoVinculo) throw new RegraInvalida();
      }
      await using var gravar = new NpgsqlCommand("""
        INSERT INTO financeiro.transacoes
          (id,tipo,descricao,categoria,centavos,data,meio,cartao,fixo,competencia)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT DO NOTHING
        """, conexao);
      foreach (var valor in new object?[] { item.Id, item.Tipo, item.Descricao, item.Categoria,
        item.Centavos, item.Data, item.Meio, item.Cartao, item.Fixo, item.Competencia })
        gravar.Parameters.AddWithValue(valor ?? DBNull.Value);
      if (await gravar.ExecuteNonQueryAsync(token) != 1) throw new Conflito();
      return (item.Id, 1);
    }, ct);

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

  private sealed class Consulta(NpgsqlConnection conexao) : IConsultaFinanceira
  {
    public async Task<Condicao?> BuscarAsync(Guid fixo, DateOnly competencia, CancellationToken ct)
    {
      await using var cmd = new NpgsqlCommand("""
        SELECT f.versao,c.descricao,c.categoria,c.inicio,f.fim,c.centavos
        FROM financeiro.fixos f JOIN financeiro.condicoes c ON (f.usuario,f.id)=(c.usuario,c.fixo)
        WHERE f.id=$1 AND c.inicio <= $2 ORDER BY c.inicio DESC LIMIT 1 FOR UPDATE OF f
        """, conexao);
      cmd.Parameters.AddWithValue(fixo);
      cmd.Parameters.AddWithValue(competencia);
      await using var leitor = await cmd.ExecuteReaderAsync(ct);
      if (!await leitor.ReadAsync(ct)) return null;
      return new(leitor.GetInt64(0), leitor.GetString(1), leitor.GetString(2),
        new(leitor.GetFieldValue<DateOnly>(3), leitor.IsDBNull(4) ? null : leitor.GetFieldValue<DateOnly>(4),
          leitor.GetInt64(5)));
    }
  }
}
