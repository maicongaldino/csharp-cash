using Cash.Application;
using Cash.Application.Planejamento;
using System.Globalization;

namespace Cash.Infrastructure;

public sealed class EscritaPlano(ConfirmacaoFinanceira confirmacao) : IEscritaPlano
{
  /// <inheritdoc/>
  public Task<Recibo> SalvarAsync(Identidade pessoa, Plano dados, CancellationToken ct) =>
    confirmacao.ExecutarAsync(pessoa, dados.Chave, PlanoCanonico(dados), async (conexao, token) =>
    {
      await EscritaVersionada.GravarAsync(conexao, dados.VersaoEsperada == 0 ? """
        INSERT INTO financeiro.planos(id,versao,renda,guardado,objetivo,percentual,nome)
        VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING
        """ : """
        UPDATE financeiro.planos SET versao=$2,renda=$3,guardado=$4,objetivo=$5,percentual=$6,nome=$7
        WHERE id=$1 AND versao=$2-1
        """, token, dados.Id, dados.VersaoEsperada + 1, dados.RendaCentavos, dados.GuardadoCentavos,
        dados.ObjetivoCentavos, dados.Percentual, dados.NomeObjetivo);
      return (dados.Id, dados.VersaoEsperada + 1);
    }, ct);

  // A escala decimal de entrada não distingue operações de planejamento.
  private static Plano PlanoCanonico(Plano dados) => dados with
  {
    Percentual = decimal.Parse(dados.Percentual.ToString("G29", CultureInfo.InvariantCulture),
      NumberStyles.Float, CultureInfo.InvariantCulture)
  };
}
