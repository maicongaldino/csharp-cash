using Cash.Application;
using Cash.Application.GastosFixos;

namespace Cash.Infrastructure;

public sealed class EscritaFixo(ConfirmacaoFinanceira confirmacao) : IEscritaFixo
{
  /// <inheritdoc/>
  public Task<Recibo> SalvarAsync(Identidade pessoa, DadosFixo dados, CancellationToken ct) =>
    confirmacao.ExecutarAsync(pessoa, dados.Chave, dados, async (conexao, token) =>
    {
      await EscritaVersionada.GravarAsync(conexao, dados.VersaoEsperada == 0 ? """
        INSERT INTO financeiro.fixos(id,versao,dia,fim) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING
        """ : """
        UPDATE financeiro.fixos SET versao=$2,dia=$3,fim=$4 WHERE id=$1 AND versao=$2-1
        """, token, dados.Id, dados.VersaoEsperada + 1, dados.Dia, dados.Fim);
      await EscritaVersionada.GravarAsync(conexao, """
        INSERT INTO financeiro.condicoes(fixo,inicio,descricao,categoria,centavos)
        VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (usuario,fixo,inicio) DO UPDATE SET descricao=excluded.descricao,
          categoria=excluded.categoria, centavos=excluded.centavos
        """, token, dados.Id, dados.Inicio, dados.Descricao, dados.Categoria, dados.Centavos);
      await EscritaVersionada.ValidarTotalAsync(conexao, """
        SELECT sum(maximo) FROM (SELECT max(centavos) AS maximo FROM financeiro.condicoes GROUP BY fixo) historico
        """, token);
      return (dados.Id, dados.VersaoEsperada + 1);
    }, ct);
}
