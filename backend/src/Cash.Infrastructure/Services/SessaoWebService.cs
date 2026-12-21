using System.Security.Cryptography;
using System.Text;
using Cash.Application.Contratos.Autenticacao;
using Npgsql;

namespace Cash.Infrastructure.Services;

/// <summary>
/// Serviço que persiste a credencial protegida de sessões Web e coordena a rotação do refresh token via bloqueio no PostgreSQL.
/// </summary>
public sealed class SessaoWebService(
    NpgsqlDataSource fonte,
    ICredencialProtector protector,
    IIdentidadeProvider provider) : ISessaoWebService
{
    private const int TamanhoBytesReferencia = 32;

    private const string SqlAbrirSessao = """
        INSERT INTO privado.sessoes (id, usuario, referencia, credencial)
        SELECT $1, $2, $3, $4
        WHERE privado.ativa($1, $2)
        ON CONFLICT DO NOTHING
        """;

    private const string SqlConsumirCredencialParaRenovacao = """
        WITH anterior AS (
            SELECT id, credencial
            FROM privado.sessoes
            WHERE id = $1
              AND usuario = $2
              AND NOT revogada
              AND credencial IS NOT NULL
              AND expira > now()
              AND atividade > now() - interval '30 minutes'
              AND privado.ativa(id, usuario)
            FOR UPDATE
        )
        UPDATE privado.sessoes AS sessao
        SET credencial = null,
            versao = versao + 1
        FROM anterior
        WHERE sessao.id = anterior.id
        RETURNING anterior.credencial, sessao.versao
        """;

    private const string SqlPersistirCredencialRenovada = """
        UPDATE privado.sessoes
        SET credencial = $3,
            atividade = now()
        WHERE id = $1
          AND versao = $2
          AND NOT revogada
          AND expira > now()
          AND privado.ativa(id, usuario)
        """;

    /// <inheritdoc/>
    public async Task<string?> AbrirAsync(Credencial credencial, CancellationToken cancellationToken)
    {
        var referenciaOpaca = GerarReferenciaOpaca();
        var identidade = credencial.Identidade;

        await using var comando = fonte.CreateCommand(SqlAbrirSessao);
        comando.Parameters.AddWithValue(identidade.Sessao);
        comando.Parameters.AddWithValue(identidade.Usuario);
        comando.Parameters.AddWithValue(SHA256.HashData(Encoding.UTF8.GetBytes(referenciaOpaca)));
        comando.Parameters.AddWithValue(protector.Cifrar(identidade.Sessao, credencial.Renovacao));

        return await comando.ExecuteNonQueryAsync(cancellationToken) == 1
            ? referenciaOpaca
            : null;
    }

    /// <inheritdoc/>
    public async Task<bool> RenovarAsync(Identidade identidade, CancellationToken cancellationToken)
    {
        // A credencial é consumida antes da chamada externa para impedir rotação concorrente entre réplicas.
        // Em caso de falha ou queda após o consumo, a sessão exige nova autenticação com segurança.
        var tomada = await ConsumirCredencialAsync(identidade, cancellationToken);
        if (tomada is null)
        {
            return false;
        }

        try
        {
            var tokenAtual = protector.Abrir(identidade.Sessao, tomada.Value.CredencialCifrada);
            var novaCredencial = await provider.RenovarAsync(tokenAtual, cancellationToken);

            if (novaCredencial?.Identidade != identidade)
            {
                return false;
            }

            return await PersistirNovaCredencialAsync(
                identidade.Sessao,
                tomada.Value.Versao,
                novaCredencial.Renovacao,
                cancellationToken);
        }
        catch (Exception erro) when (erro is CryptographicException or HttpRequestException or TaskCanceledException)
        {
            return false;
        }
    }

    private static string GerarReferenciaOpaca() =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(TamanhoBytesReferencia))
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');

    private async Task<(byte[] CredencialCifrada, long Versao)?> ConsumirCredencialAsync(
        Identidade identidade,
        CancellationToken cancellationToken)
    {
        await using var comando = fonte.CreateCommand(SqlConsumirCredencialParaRenovacao);
        comando.Parameters.AddWithValue(identidade.Sessao);
        comando.Parameters.AddWithValue(identidade.Usuario);

        await using var leitor = await comando.ExecuteReaderAsync(cancellationToken);
        if (!await leitor.ReadAsync(cancellationToken))
        {
            return null;
        }

        return (leitor.GetFieldValue<byte[]>(0), leitor.GetInt64(1));
    }

    private async Task<bool> PersistirNovaCredencialAsync(
        Guid sessaoId,
        long versaoEsperada,
        string novoRefreshToken,
        CancellationToken cancellationToken)
    {
        await using var comando = fonte.CreateCommand(SqlPersistirCredencialRenovada);
        comando.Parameters.AddWithValue(sessaoId);
        comando.Parameters.AddWithValue(versaoEsperada);
        comando.Parameters.AddWithValue(protector.Cifrar(sessaoId, novoRefreshToken));

        return await comando.ExecuteNonQueryAsync(cancellationToken) == 1;
    }
}
