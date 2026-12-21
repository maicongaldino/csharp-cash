using Cash.Application;
using Cash.Domain;
using Npgsql;

namespace Cash.Infrastructure;

internal static class EscritaVersionada
{
  /// <summary>Exige uma única alteração para detectar edição concorrente ou criação duplicada.</summary>
  internal static async Task GravarAsync(NpgsqlConnection conexao, string sql, CancellationToken ct,
    params object?[] parametros)
  {
    await using var cmd = new NpgsqlCommand(sql, conexao);
    foreach (var valor in parametros) cmd.Parameters.AddWithValue(valor ?? DBNull.Value);
    if (await cmd.ExecuteNonQueryAsync(ct) != 1) throw new VersaoDivergente();
  }

  /// <summary>Rejeita a operação quando a soma da conta supera o teto de precisão.</summary>
  internal static async Task ValidarTotalAsync(NpgsqlConnection conexao, string sql, CancellationToken ct)
  {
    await using var cmd = new NpgsqlCommand(sql, conexao);
    if (await cmd.ExecuteScalarAsync(ct) is decimal total && total > Dinheiro.LimiteCentavos)
      throw new RegraInvalida();
  }
}
