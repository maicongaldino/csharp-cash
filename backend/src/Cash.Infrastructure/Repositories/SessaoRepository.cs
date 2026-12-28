using Cash.Application.Contracts.Autenticacao;
using Npgsql;

namespace Cash.Infrastructure.Repositories;

/// <summary>
/// Repositório que gerencia o estado autoritativo das sessões Web e Bearer no schema privado de aplicação do PostgreSQL.
/// </summary>
public sealed class SessaoRepository(NpgsqlDataSource fonte) : ISessaoRepository
{
    private const string SqlRegistrarSessaoBearer = """
        INSERT INTO privado.sessoes (id, usuario)
        SELECT $1, $2
        WHERE privado.ativa($1, $2)
        ON CONFLICT DO NOTHING
        """;

    private const string SqlConsultarSessaoBearer = """
        UPDATE privado.sessoes AS sessao
        SET atividade = now()
        WHERE sessao.usuario = $1
          AND sessao.id = $2
          AND sessao.referencia IS NULL
          AND NOT sessao.revogada
          AND sessao.expira > now()
          AND sessao.atividade > now() - interval '30 minutes'
          AND privado.ativa(sessao.id, sessao.usuario)
        RETURNING sessao.usuario, sessao.id
        """;

    private const string SqlConsultarSessaoCookie = """
        UPDATE privado.sessoes AS sessao
        SET atividade = now()
        WHERE sessao.referencia = $1
          AND sessao.referencia IS NOT NULL
          AND sessao.credencial IS NOT NULL
          AND NOT sessao.revogada
          AND sessao.expira > now()
          AND sessao.atividade > now() - interval '30 minutes'
          AND privado.ativa(sessao.id, sessao.usuario)
        RETURNING sessao.usuario, sessao.id
        """;

    private const string SqlRegistrarRevogacaoGlobal = """
        INSERT INTO privado.revogacoes (usuario, ate)
        VALUES ($1, clock_timestamp())
        ON CONFLICT (usuario) DO UPDATE
            SET ate = greatest(privado.revogacoes.ate, excluded.ate)
        """;

    private const string SqlRevogarSessoes = """
        UPDATE privado.sessoes
        SET revogada = true,
            credencial = null,
            versao = versao + 1
        WHERE usuario = $1
          AND (id = $2 OR $3)
        """;

    private const string SqlExcluirConta = "SELECT privado.excluir_conta($1)";

    /// <inheritdoc/>
    public async Task<Identidade?> ConsultarPorBearerAsync(
        Identidade identidade,
        CancellationToken cancellationToken)
    {
        await RegistrarSessaoBearerSeAtivaAsync(identidade, cancellationToken);

        await using var comando = fonte.CreateCommand(SqlConsultarSessaoBearer);
        comando.Parameters.AddWithValue(identidade.Usuario);
        comando.Parameters.AddWithValue(identidade.Sessao);

        await using var leitor = await comando.ExecuteReaderAsync(cancellationToken);
        return await leitor.ReadAsync(cancellationToken)
            ? new Identidade(leitor.GetGuid(0), leitor.GetGuid(1))
            : null;
    }

    /// <inheritdoc/>
    public async Task<Identidade?> ConsultarPorHashCookieAsync(
        byte[] hashReferencia,
        CancellationToken cancellationToken)
    {
        await using var comando = fonte.CreateCommand(SqlConsultarSessaoCookie);
        comando.Parameters.AddWithValue(hashReferencia);

        await using var leitor = await comando.ExecuteReaderAsync(cancellationToken);
        return await leitor.ReadAsync(cancellationToken)
            ? new Identidade(leitor.GetGuid(0), leitor.GetGuid(1))
            : null;
    }

    /// <inheritdoc/>
    public async Task RevogarAsync(
        Identidade identidade,
        bool todas,
        CancellationToken cancellationToken)
    {
        await using var conexao = await fonte.OpenConnectionAsync(cancellationToken);
        await using var transacao = await conexao.BeginTransactionAsync(cancellationToken);

        if (todas)
        {
            await RegistrarBarreiraDeRevogacaoGlobalAsync(conexao, identidade.Usuario, cancellationToken);
        }

        await using var comando = new NpgsqlCommand(SqlRevogarSessoes, conexao);
        comando.Parameters.AddWithValue(identidade.Usuario);
        comando.Parameters.AddWithValue(identidade.Sessao);
        comando.Parameters.AddWithValue(todas);
        await comando.ExecuteNonQueryAsync(cancellationToken);

        await transacao.CommitAsync(cancellationToken);
    }

    /// <inheritdoc/>
    public async Task ExcluirDadosUsuarioAsync(
        Guid usuario,
        CancellationToken cancellationToken)
    {
        await using var conexao = await fonte.OpenConnectionAsync(cancellationToken);
        await using var transacao = await conexao.BeginTransactionAsync(cancellationToken);

        await using var comando = new NpgsqlCommand(SqlExcluirConta, conexao, transacao);
        comando.Parameters.AddWithValue(usuario);
        await comando.ExecuteNonQueryAsync(cancellationToken);

        await transacao.CommitAsync(cancellationToken);
    }

    private async Task RegistrarSessaoBearerSeAtivaAsync(
        Identidade identidade,
        CancellationToken cancellationToken)
    {
        await using var registro = fonte.CreateCommand(SqlRegistrarSessaoBearer);
        registro.Parameters.AddWithValue(identidade.Sessao);
        registro.Parameters.AddWithValue(identidade.Usuario);
        await registro.ExecuteNonQueryAsync(cancellationToken);
    }

    private static async Task RegistrarBarreiraDeRevogacaoGlobalAsync(
        NpgsqlConnection conexao,
        Guid usuario,
        CancellationToken cancellationToken)
    {
        await using var barreira = new NpgsqlCommand(SqlRegistrarRevogacaoGlobal, conexao);
        barreira.Parameters.AddWithValue(usuario);
        await barreira.ExecuteNonQueryAsync(cancellationToken);
    }
}
