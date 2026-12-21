using System.Globalization;
using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.Operacoes;
using Cash.Application.Planejamento;
using Cash.Application.Planejamento.UseCases.Salvar;
using Cash.Infrastructure.Data;

namespace Cash.Infrastructure.Repositories;

/// <summary>
/// Repositório que persiste o planejamento financeiro único da conta normalizando a escala decimal para idempotência consistente.
/// </summary>
public sealed class PlanejamentoRepository(ConfirmacaoFinanceira confirmacao) : IPlanejamentoRepository
{
    private const string SqlInserirPlano = """
        INSERT INTO financeiro.planos (id, versao, renda, guardado, objetivo, percentual, nome)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT DO NOTHING
        """;

    private const string SqlAtualizarPlano = """
        UPDATE financeiro.planos
        SET versao = $2,
            renda = $3,
            guardado = $4,
            objetivo = $5,
            percentual = $6,
            nome = $7
        WHERE id = $1
          AND versao = $2 - 1
        """;

    /// <inheritdoc/>
    public Task<Recibo> SalvarAsync(
        Identidade pessoa,
        Plano dados,
        CancellationToken cancellationToken) =>
        confirmacao.ExecutarAsync(
            pessoa,
            dados.Chave,
            NormalizarParaIdempotencia(dados),
            async (conexao, token) =>
            {
                var novaVersao = dados.VersaoEsperada + 1;
                var sql = dados.VersaoEsperada == 0 ? SqlInserirPlano : SqlAtualizarPlano;

                await EscritaVersionada.GravarAsync(
                    conexao,
                    sql,
                    token,
                    dados.Id,
                    novaVersao,
                    dados.RendaCentavos,
                    dados.GuardadoCentavos,
                    dados.ObjetivoCentavos,
                    dados.Percentual,
                    dados.NomeObjetivo);

                return (dados.Id, novaVersao);
            },
            cancellationToken);

    // Zeros à direita na escala decimal (ex.: 15.5 vs 15.50) representam o mesmo comando de planejamento.
    private static Plano NormalizarParaIdempotencia(Plano dados)
    {
        var textoCanonico = dados.Percentual.ToString("G29", CultureInfo.InvariantCulture);
        var percentualCanonico = decimal.Parse(textoCanonico, NumberStyles.Float, CultureInfo.InvariantCulture);
        return dados with {
            Percentual = percentualCanonico
        };
    }
}
