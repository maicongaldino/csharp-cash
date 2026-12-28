using Cash.Application.Contracts.Autenticacao;
using Npgsql;

namespace Cash.Infrastructure.Repositories;

/// <summary>
/// Repositório PostgreSQL para consulta e manutenção do nome ou apelido em <c>privado.perfis</c>.
/// </summary>
public sealed class PerfilRepository(NpgsqlDataSource fonte) : IPerfilRepository
{
    private const string SqlConsultarNome = """
        SELECT nome
        FROM privado.perfis
        WHERE usuario = $1
        """;

    private const string SqlSincronizarInicial = """
        INSERT INTO privado.perfis (usuario, nome, editado_manualmente, atualizado_em)
        VALUES ($1, $2, false, now())
        ON CONFLICT (usuario) DO UPDATE
            SET nome = excluded.nome,
                atualizado_em = now()
            WHERE NOT privado.perfis.editado_manualmente
              AND privado.perfis.nome = ''
        """;

    private const string SqlSalvarManual = """
        INSERT INTO privado.perfis (usuario, nome, editado_manualmente, atualizado_em)
        VALUES ($1, $2, true, now())
        ON CONFLICT (usuario) DO UPDATE
            SET nome = excluded.nome,
                editado_manualmente = true,
                atualizado_em = now()
        """;

    /// <inheritdoc/>
    public async Task<string?> ConsultarNomeAsync(Guid usuario, CancellationToken cancellationToken)
    {
        await using var comando = fonte.CreateCommand(SqlConsultarNome);
        comando.Parameters.AddWithValue(usuario);

        var resultado = await comando.ExecuteScalarAsync(cancellationToken) as string;
        return string.IsNullOrWhiteSpace(resultado) ? null : resultado;
    }

    /// <inheritdoc/>
    public async Task SincronizarNomeInicialAsync(Guid usuario, string nome, CancellationToken cancellationToken)
    {
        var sugestao = PoliticaNomeUsuario.ExtrairSugestao(nome);
        if (sugestao is null)
        {
            return;
        }

        await using var comando = fonte.CreateCommand(SqlSincronizarInicial);
        comando.Parameters.AddWithValue(usuario);
        comando.Parameters.AddWithValue(sugestao);
        await comando.ExecuteNonQueryAsync(cancellationToken);
    }

    /// <inheritdoc/>
    public async Task SalvarNomeAsync(Guid usuario, string? nome, CancellationToken cancellationToken)
    {
        if (!PoliticaNomeUsuario.TentarNormalizar(nome, out var normalizado))
        {
            throw new ArgumentException("Nome ou apelido inválido.", nameof(nome));
        }

        await using var comando = fonte.CreateCommand(SqlSalvarManual);
        comando.Parameters.AddWithValue(usuario);
        comando.Parameters.AddWithValue(normalizado ?? string.Empty);
        await comando.ExecuteNonQueryAsync(cancellationToken);
    }
}
