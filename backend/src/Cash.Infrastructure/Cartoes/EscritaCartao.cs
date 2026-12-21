using Cash.Application;
using Cash.Application.Cartoes;

namespace Cash.Infrastructure;

public sealed class EscritaCartao(ConfirmacaoFinanceira confirmacao) : IEscritaCartao
{
  /// <inheritdoc/>
  public Task<Recibo> SalvarAsync(Identidade pessoa, DadosCartao dados, CancellationToken ct) =>
    confirmacao.ExecutarAsync(pessoa, dados.Chave, dados, async (conexao, token) =>
    {
      await EscritaVersionada.GravarAsync(conexao, dados.VersaoEsperada == 0 ? """
        INSERT INTO financeiro.cartoes(id,versao,nome,limite_centavos,arquivado)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING
        """ : """
        UPDATE financeiro.cartoes SET versao=$2,nome=$3,limite_centavos=$4,arquivado=$5
        WHERE id=$1 AND versao=$2-1
        """, token, dados.Id, dados.VersaoEsperada + 1, dados.Nome, dados.LimiteCentavos, dados.Arquivado);
      await EscritaVersionada.ValidarTotalAsync(conexao, "SELECT sum(limite_centavos) FROM financeiro.cartoes", token);
      return (dados.Id, dados.VersaoEsperada + 1);
    }, ct);
}
