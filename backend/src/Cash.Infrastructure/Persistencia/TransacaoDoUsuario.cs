using System.Data;
using Cash.Application.Contratos.Autenticacao;
using Npgsql;

namespace Cash.Infrastructure.Persistencia;

/// <summary>
/// Abre uma transação PostgreSQL e fixa o identificador do usuário na sessão local da transação para aplicar RLS com segurança em pools reutilizados.
/// </summary>
public sealed class TransacaoDoUsuario(NpgsqlDataSource fonte)
{
    private const string SqlDefinirUsuario = "SELECT set_config('cash.usuario', $1, true)";

    /// <summary>
    /// Executa a operação fornecida dentro de uma transação isolada para o usuário autenticado e realiza commit ao concluir.
    /// </summary>
    /// <typeparam name="TResultado">Tipo do resultado retornado pela operação.</typeparam>
    /// <param name="identidade">Identidade validada proprietária da conta.</param>
    /// <param name="executar">Ação executada sobre a conexão já vinculada à transação e ao contexto RLS.</param>
    /// <param name="cancellationToken">Token de cancelamento da operação.</param>
    /// <param name="isolamento">Nível de isolamento desejado para a transação.</param>
    /// <returns>Resultado produzido pela ação executada.</returns>
    public async Task<TResultado> ExecutarAsync<TResultado>(
        Identidade identidade,
        Func<NpgsqlConnection, CancellationToken, Task<TResultado>> executar,
        CancellationToken cancellationToken,
        IsolationLevel isolamento = IsolationLevel.ReadCommitted)
    {
        if (identidade.Usuario == Guid.Empty)
        {
            throw new ArgumentException("Usuário inválido para abrir transação.", nameof(identidade));
        }

        await using var conexao = await fonte.OpenConnectionAsync(cancellationToken);
        await using var transacao = await conexao.BeginTransactionAsync(isolamento, cancellationToken);

        await DefinirContextoDeUsuarioAsync(conexao, identidade.Usuario, cancellationToken);

        var resultado = await executar(conexao, cancellationToken);
        await transacao.CommitAsync(cancellationToken);
        return resultado;
    }

    private static async Task DefinirContextoDeUsuarioAsync(
        NpgsqlConnection conexao,
        Guid usuario,
        CancellationToken cancellationToken)
    {
        await using var comando = new NpgsqlCommand(SqlDefinirUsuario, conexao);
        comando.Parameters.AddWithValue(usuario.ToString());
        await comando.ExecuteNonQueryAsync(cancellationToken);
    }
}
