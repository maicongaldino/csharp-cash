using Cash.Application.Contracts.Autenticacao;
using Npgsql;

namespace Cash.Infrastructure.Repositories;

/// <summary>
/// Repositório PostgreSQL para consulta e manutenção do perfil (nome/apelido e foto) em <c>privado.perfis</c>.
/// </summary>
public sealed class PerfilRepository(NpgsqlDataSource fonte) : IPerfilRepository
{
    private const string SqlConsultarNome = """
        SELECT nome
        FROM privado.perfis
        WHERE usuario = $1
        """;

    private const string SqlConsultarPerfil = """
        SELECT nome, foto_url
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

    private const string SqlSincronizarFotoInicial = """
        INSERT INTO privado.perfis (usuario, nome, editado_manualmente, foto_url, foto_editada_manualmente, atualizado_em)
        VALUES ($1, '', false, $2, false, now())
        ON CONFLICT (usuario) DO UPDATE
            SET foto_url = excluded.foto_url,
                atualizado_em = now()
            WHERE NOT privado.perfis.foto_editada_manualmente
        """;

    private const string SqlSalvarFoto = """
        INSERT INTO privado.perfis (usuario, nome, editado_manualmente, foto_url, foto_editada_manualmente, atualizado_em)
        VALUES ($1, '', false, $2, true, now())
        ON CONFLICT (usuario) DO UPDATE
            SET foto_url = excluded.foto_url,
                foto_editada_manualmente = true,
                atualizado_em = now()
        """;

    private const string SqlRemoverFoto = """
        INSERT INTO privado.perfis (usuario, nome, editado_manualmente, foto_url, foto_editada_manualmente, atualizado_em)
        VALUES ($1, '', false, NULL, true, now())
        ON CONFLICT (usuario) DO UPDATE
            SET foto_url = NULL,
                foto_editada_manualmente = true,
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
    public async Task<PerfilConta> ConsultarPerfilAsync(Guid usuario, CancellationToken cancellationToken)
    {
        await using var comando = fonte.CreateCommand(SqlConsultarPerfil);
        comando.Parameters.AddWithValue(usuario);

        await using var leitor = await comando.ExecuteReaderAsync(cancellationToken);
        if (!await leitor.ReadAsync(cancellationToken))
        {
            return new PerfilConta(null, null);
        }

        var nomeBruto = leitor.IsDBNull(0) ? null : leitor.GetString(0);
        var fotoBruta = leitor.IsDBNull(1) ? null : leitor.GetString(1);
        var nome = string.IsNullOrWhiteSpace(nomeBruto) ? null : nomeBruto;
        var fotoUrl = PoliticaFotoUsuario.Normalizar(fotoBruta);
        return new PerfilConta(nome, fotoUrl);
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

    /// <inheritdoc/>
    public async Task SincronizarFotoInicialAsync(Guid usuario, string fotoUrl, CancellationToken cancellationToken)
    {
        var normalizada = PoliticaFotoUsuario.Normalizar(fotoUrl);
        if (normalizada is null)
        {
            return;
        }

        await using var comando = fonte.CreateCommand(SqlSincronizarFotoInicial);
        comando.Parameters.AddWithValue(usuario);
        comando.Parameters.AddWithValue(normalizada);
        await comando.ExecuteNonQueryAsync(cancellationToken);
    }

    /// <inheritdoc/>
    public async Task SalvarFotoAsync(Guid usuario, string fotoUrl, CancellationToken cancellationToken)
    {
        var normalizada = PoliticaFotoUsuario.Normalizar(fotoUrl)
            ?? throw new ArgumentException("Foto de perfil inválida.", nameof(fotoUrl));

        await using var comando = fonte.CreateCommand(SqlSalvarFoto);
        comando.Parameters.AddWithValue(usuario);
        comando.Parameters.AddWithValue(normalizada);
        await comando.ExecuteNonQueryAsync(cancellationToken);
    }

    /// <inheritdoc/>
    public async Task RemoverFotoAsync(Guid usuario, CancellationToken cancellationToken)
    {
        await using var comando = fonte.CreateCommand(SqlRemoverFoto);
        comando.Parameters.AddWithValue(usuario);
        await comando.ExecuteNonQueryAsync(cancellationToken);
    }
}
