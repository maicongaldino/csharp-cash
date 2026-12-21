using Cash.Application;
using Npgsql;

namespace Cash.Infrastructure;

/// <summary>Bloqueia o fixo e lê a última condição iniciada até a competência do pagamento.</summary>
internal sealed class ConsultaDeVigencia(NpgsqlConnection conexao) : IConsultaVigencia
{
  public async Task<CondicaoDoFixo?> BuscarAsync(Guid fixo, DateOnly competencia, CancellationToken ct)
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
