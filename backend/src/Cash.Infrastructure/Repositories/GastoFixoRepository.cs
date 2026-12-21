using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.Operacoes;
using Cash.Application.GastosFixos;
using Cash.Application.GastosFixos.UseCases.Salvar;
using Cash.Infrastructure.Data;

namespace Cash.Infrastructure.Repositories;

/// <summary>
/// Repositório que persiste o gasto fixo e a respectiva condição de vigência na mesma transação, validando o teto histórico agregado.
/// </summary>
public sealed class GastoFixoRepository(ConfirmacaoFinanceira confirmacao) : IGastoFixoRepository
{
    private const string SqlInserirFixo = """
        INSERT INTO financeiro.fixos (id, versao, dia, fim)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT DO NOTHING
        """;

    private const string SqlAtualizarFixo = """
        UPDATE financeiro.fixos
        SET versao = $2,
            dia = $3,
            fim = $4
        WHERE id = $1
          AND versao = $2 - 1
        """;

    private const string SqlUpsertCondicao = """
        INSERT INTO financeiro.condicoes (fixo, inicio, descricao, categoria, centavos)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (usuario, fixo, inicio) DO UPDATE
            SET descricao = excluded.descricao,
                categoria = excluded.categoria,
                centavos = excluded.centavos
        """;

    private const string SqlTotalMaximoHistorico = """
        SELECT sum(maximo)
        FROM (
            SELECT max(centavos) AS maximo
            FROM financeiro.condicoes
            GROUP BY fixo
        ) AS historico
        """;

    /// <inheritdoc/>
    public Task<Recibo> SalvarAsync(
        Identidade pessoa,
        DadosFixo dados,
        CancellationToken cancellationToken) =>
        confirmacao.ExecutarAsync(
            pessoa,
            dados.Chave,
            dados,
            async (conexao, token) =>
            {
                var novaVersao = dados.VersaoEsperada + 1;
                var sqlFixo = dados.VersaoEsperada == 0 ? SqlInserirFixo : SqlAtualizarFixo;

                await EscritaVersionada.GravarAsync(
                    conexao,
                    sqlFixo,
                    token,
                    dados.Id,
                    novaVersao,
                    dados.Dia,
                    dados.Fim);

                await EscritaVersionada.GravarAsync(
                    conexao,
                    SqlUpsertCondicao,
                    token,
                    dados.Id,
                    dados.Inicio,
                    dados.Descricao,
                    dados.Categoria,
                    dados.Centavos);

                await EscritaVersionada.ValidarTotalAsync(conexao, SqlTotalMaximoHistorico, token);
                return (dados.Id, novaVersao);
            },
            cancellationToken);
}
