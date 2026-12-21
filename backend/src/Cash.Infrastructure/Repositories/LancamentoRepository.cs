using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.Exceptions;
using Cash.Application.Contratos.Lancamentos;
using Cash.Application.Contratos.Operacoes;
using Cash.Domain.Entities;
using Cash.Domain.Exceptions;
using Cash.Infrastructure.Data;
using Npgsql;

namespace Cash.Infrastructure.Repositories;

/// <summary>
/// Repositório que persiste lançamentos avulsos e pagamentos de gastos fixos garantindo validação de teto,
/// disponibilidade do cartão e unicidade de pagamento na mesma transação.
/// </summary>
public sealed class LancamentoRepository(ConfirmacaoFinanceira confirmacao) : ILancamentoRepository
{
    private const string SqlSomaTransacoes =
        "SELECT coalesce(sum(centavos), 0)::bigint FROM financeiro.transacoes";

    private const string SqlConsultarCartaoParaVinculo =
        "SELECT arquivado FROM financeiro.cartoes WHERE id = $1 FOR SHARE";

    private const string SqlInserirTransacao = """
        INSERT INTO financeiro.transacoes
            (id, tipo, descricao, categoria, centavos, data, meio, cartao, fixo, competencia)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT DO NOTHING
        """;

    /// <inheritdoc/>
    public Task<Recibo> ExecutarAsync<TComando>(
        Identidade pessoa,
        Guid chave,
        TComando comando,
        Func<IVigenciaRepository, CancellationToken, Task<Lancamento>> preparar,
        CancellationToken cancellationToken) =>
        confirmacao.ExecutarAsync(
            pessoa,
            chave,
            comando,
            async (conexao, token) =>
            {
                var lancamento = await preparar(new VigenciaRepository(conexao), token);

                var totalAcumulado = await ObterTotalTransacoesAsync(conexao, token);
                lancamento.Validar(totalAcumulado);

                await ValidarCartaoSeInformadoAsync(conexao, lancamento.Cartao, token);
                await InserirTransacaoAsync(conexao, lancamento, token);

                return (lancamento.Id, 1L);
            },
            cancellationToken);

    private static async Task<long> ObterTotalTransacoesAsync(
        NpgsqlConnection conexao,
        CancellationToken cancellationToken)
    {
        await using var comando = new NpgsqlCommand(SqlSomaTransacoes, conexao);
        return (long)(await comando.ExecuteScalarAsync(cancellationToken))!;
    }

    private static async Task ValidarCartaoSeInformadoAsync(
        NpgsqlConnection conexao,
        Guid? cartaoId,
        CancellationToken cancellationToken)
    {
        if (cartaoId is not Guid id)
        {
            return;
        }

        // FOR SHARE impede arquivamento concorrente do cartão enquanto o lançamento é gravado.
        await using var comando = new NpgsqlCommand(SqlConsultarCartaoParaVinculo, conexao);
        comando.Parameters.AddWithValue(id);

        if (await comando.ExecuteScalarAsync(cancellationToken) is not bool arquivado
            || !new Cartao(arquivado).AceitaNovoVinculo)
        {
            throw new RegraInvalidaException("O cartão informado não existe ou está arquivado para novos vínculos.");
        }
    }

    private static async Task InserirTransacaoAsync(
        NpgsqlConnection conexao,
        Lancamento lancamento,
        CancellationToken cancellationToken)
    {
        await using var comando = new NpgsqlCommand(SqlInserirTransacao, conexao);
        object?[] parametros =
        [
            lancamento.Id,
            lancamento.Tipo,
            lancamento.Descricao,
            lancamento.Categoria,
            lancamento.Centavos,
            lancamento.Data,
            lancamento.Meio,
            lancamento.Cartao,
            lancamento.Fixo,
            lancamento.Competencia
        ];

        foreach (var valor in parametros)
        {
            comando.Parameters.AddWithValue(valor ?? DBNull.Value);
        }

        if (await comando.ExecuteNonQueryAsync(cancellationToken) != 1)
        {
            throw new ConflitoFinanceiroException("O lançamento ou o pagamento da competência informada já foi registrado.");
        }
    }
}
