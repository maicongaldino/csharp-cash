using System.Security.Cryptography;
using System.Text.Json;
using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.Exceptions;
using Cash.Application.Contracts.Operacoes;
using Cash.Domain.Exceptions;
using Cash.Infrastructure.Services;
using Npgsql;

namespace Cash.Infrastructure.Data;

/// <summary>
/// Coordena a escrita idempotente de alterações financeiras, confirmando dados, revisão, recibo e evento da outbox na mesma transação.
/// </summary>
public sealed class ConfirmacaoFinanceira(TransacaoDoUsuario transacao, SinalDeDespachoService? sinal = null)
{
    private const string SqlTravaDaConta =
        "SELECT pg_advisory_xact_lock(hashtextextended(financeiro.usuario()::text, 0))";

    private const string SqlConsultarRecibo = """
        SELECT conteudo, id, versao, revisao
        FROM financeiro.recibos
        WHERE chave = $1
        """;

    private const string SqlGravarReciboEOutbox = """
        WITH recibo AS (
            INSERT INTO financeiro.recibos (chave, conteudo, id, versao, revisao)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING revisao
        )
        INSERT INTO financeiro.outbox (geracao, revisao)
        SELECT revisoes.geracao, revisoes.revisao
        FROM financeiro.revisoes AS revisoes
        JOIN recibo USING (revisao)
        """;

    /// <summary>
    /// Executa a escrita financeira com bloqueio por conta. Em reenvios idênticos devolve o recibo anterior sem avançar a revisão;
    /// em reutilização da mesma chave com conteúdo divergente lança <see cref="ConflitoFinanceiroException"/>.
    /// </summary>
    internal async Task<Recibo> ExecutarAsync<TComando>(
        Identidade pessoa,
        Guid chave,
        TComando comando,
        Func<NpgsqlConnection, CancellationToken, Task<(Guid Id, long Versao)>> aplicar,
        CancellationToken cancellationToken)
    {
        if (chave == Guid.Empty)
        {
            throw new RegraInvalidaException("A chave de idempotência da operação é obrigatória.");
        }

        var hashConteudo = CalcularHashOperacao(comando);

        var recibo = await transacao.ExecutarAsync(
            pessoa,
            async (conexao, token) =>
            {
                // Serializa inclusive a primeira escrita da conta sem consumir revisão em reenvios.
                await AdquirirTravaDaContaAsync(conexao, token);

                var reciboAnterior = await ConsultarReciboExistenteAsync(conexao, chave, hashConteudo, token);
                if (reciboAnterior is not null)
                {
                    return reciboAnterior;
                }

                var alteracao = await aplicar(conexao, token);
                var revisao = await RevisaoDaConta.AvancarAsync(conexao, token);

                await GravarReciboEOutboxAsync(conexao, chave, hashConteudo, alteracao.Id, alteracao.Versao, revisao, token);
                return new Recibo(alteracao.Id, alteracao.Versao, revisao);
            },
            cancellationToken);

        sinal?.Acordar();
        return recibo;
    }

    private static byte[] CalcularHashOperacao<TComando>(TComando comando)
    {
        var cargaCanonica = JsonSerializer.SerializeToUtf8Bytes(new {
            Operacao = typeof(TComando).Name,
            comando
        });
        return SHA256.HashData(cargaCanonica);
    }

    private static async Task AdquirirTravaDaContaAsync(
        NpgsqlConnection conexao,
        CancellationToken cancellationToken)
    {
        await using var trava = new NpgsqlCommand(SqlTravaDaConta, conexao);
        await trava.ExecuteNonQueryAsync(cancellationToken);
    }

    private static async Task<Recibo?> ConsultarReciboExistenteAsync(
        NpgsqlConnection conexao,
        Guid chave,
        byte[] hashEsperado,
        CancellationToken cancellationToken)
    {
        await using var comando = new NpgsqlCommand(SqlConsultarRecibo, conexao);
        comando.Parameters.AddWithValue(chave);

        await using var leitor = await comando.ExecuteReaderAsync(cancellationToken);
        if (!await leitor.ReadAsync(cancellationToken))
        {
            return null;
        }

        var hashArmazenado = leitor.GetFieldValue<byte[]>(0);
        if (!hashEsperado.SequenceEqual(hashArmazenado))
        {
            throw new ConflitoFinanceiroException("A chave de idempotência já foi utilizada com conteúdo diferente.");
        }

        return new Recibo(leitor.GetGuid(1), leitor.GetInt64(2), leitor.GetInt64(3));
    }

    private static async Task GravarReciboEOutboxAsync(
        NpgsqlConnection conexao,
        Guid chave,
        byte[] hashConteudo,
        Guid registroId,
        long versao,
        long revisao,
        CancellationToken cancellationToken)
    {
        await using var comando = new NpgsqlCommand(SqlGravarReciboEOutbox, conexao);
        comando.Parameters.AddWithValue(chave);
        comando.Parameters.AddWithValue(hashConteudo);
        comando.Parameters.AddWithValue(registroId);
        comando.Parameters.AddWithValue(versao);
        comando.Parameters.AddWithValue(revisao);

        if (await comando.ExecuteNonQueryAsync(cancellationToken) != 1)
        {
            throw new ConflitoFinanceiroException("Não foi possível confirmar o recibo e o aviso da revisão.");
        }
    }
}
