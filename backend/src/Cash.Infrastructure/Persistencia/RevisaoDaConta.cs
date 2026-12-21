using Npgsql;

namespace Cash.Infrastructure;

public static class RevisaoDaConta
{
  // O bloqueio da linha permanece até o commit da operação financeira.
  public static async Task<long> AvancarAsync(NpgsqlConnection conexao, CancellationToken ct)
  {
    await using var cmd = new NpgsqlCommand("""
      INSERT INTO financeiro.revisoes AS conta (revisao) VALUES (1)
      ON CONFLICT (usuario) DO UPDATE SET revisao = conta.revisao + 1
      RETURNING revisao
      """, conexao);
    return (long)(await cmd.ExecuteScalarAsync(ct) ?? throw new InvalidOperationException("Revisão ausente."));
  }
}
