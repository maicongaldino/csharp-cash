using Cash.Application.Contratos.Autenticacao;
using Npgsql;

namespace Cash.Infrastructure.Repositories;

/// <summary>
/// Repositório que verifica passivamente se uma sessão continua ativa no banco sem atualizar sua marca de última atividade.
/// </summary>
public sealed class ValidadeSessaoRepository(NpgsqlDataSource fonte) : IValidadeSessaoRepository
{
    private const string SqlVerificarSessaoAtiva = """
        SELECT EXISTS (
            SELECT
            FROM privado.sessoes AS sessao
            WHERE sessao.usuario = $1
              AND sessao.id = $2
              AND NOT sessao.revogada
              AND sessao.expira > now()
              AND sessao.atividade > now() - interval '30 minutes'
              AND (sessao.referencia IS NULL OR sessao.credencial IS NOT NULL)
              AND privado.ativa(sessao.id, sessao.usuario)
        )
        """;

    /// <inheritdoc/>
    public async Task<bool> AtivaAsync(Identidade pessoa, CancellationToken cancellationToken)
    {
        // Avisos passivos de tempo real não devem estender a janela de inatividade da sessão.
        await using var comando = fonte.CreateCommand(SqlVerificarSessaoAtiva);
        comando.Parameters.AddWithValue(pessoa.Usuario);
        comando.Parameters.AddWithValue(pessoa.Sessao);

        return await comando.ExecuteScalarAsync(cancellationToken) is true;
    }
}
