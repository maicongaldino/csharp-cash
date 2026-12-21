using Npgsql;

namespace Cash.Infrastructure.Persistencia;

/// <summary>
/// Controla o contador monotônico de revisões por conta dentro de uma transação financeira.
/// </summary>
public static class RevisaoDaConta
{
    private const string SqlAvancarRevisao = """
        INSERT INTO financeiro.revisoes AS conta (revisao)
        VALUES (1)
        ON CONFLICT (usuario) DO UPDATE
            SET revisao = conta.revisao + 1
        RETURNING revisao
        """;

    /// <summary>
    /// Incrementa e retorna a nova revisão da conta mantendo o bloqueio da linha até o commit da transação.
    /// </summary>
    /// <param name="conexao">Conexão aberta com transação e contexto RLS ativos.</param>
    /// <param name="cancellationToken">Token de cancelamento da operação.</param>
    /// <returns>Número da nova revisão confirmada na transação.</returns>
    public static async Task<long> AvancarAsync(NpgsqlConnection conexao, CancellationToken cancellationToken)
    {
        await using var comando = new NpgsqlCommand(SqlAvancarRevisao, conexao);
        var valor = await comando.ExecuteScalarAsync(cancellationToken);

        return valor is long revisao
            ? revisao
            : throw new InvalidOperationException("Revisão da conta não retornada pelo banco.");
    }
}
