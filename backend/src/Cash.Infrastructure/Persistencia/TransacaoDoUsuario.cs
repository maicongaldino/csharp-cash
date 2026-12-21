using Cash.Application;
using Npgsql;

namespace Cash.Infrastructure;

/// <summary>Limita o contexto de usuário à transação para permitir reutilização segura da conexão.</summary>
public sealed class TransacaoDoUsuario(NpgsqlDataSource fonte)
{
  public async Task<T> ExecutarAsync<T>(Identidade identidade,
    Func<NpgsqlConnection, CancellationToken, Task<T>> executar, CancellationToken ct,
    System.Data.IsolationLevel isolamento = System.Data.IsolationLevel.ReadCommitted)
  {
    if (identidade.Usuario == Guid.Empty) throw new ArgumentException("Usuário inválido.");
    await using var conexao = await fonte.OpenConnectionAsync(ct);
    await using var transacao = await conexao.BeginTransactionAsync(isolamento, ct);
    await using var contexto = new NpgsqlCommand("SELECT set_config('cash.usuario', $1, true)", conexao);
    contexto.Parameters.AddWithValue(identidade.Usuario.ToString());
    await contexto.ExecuteNonQueryAsync(ct);
    var resultado = await executar(conexao, ct);
    await transacao.CommitAsync(ct);
    return resultado;
  }
}
