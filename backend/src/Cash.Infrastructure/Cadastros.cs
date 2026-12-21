using Cash.Application;
using Cash.Domain;
using Npgsql;
using System.Globalization;

namespace Cash.Infrastructure;

public sealed partial class RegistroFinanceiro
{
  public Task<Recibo> SalvarAsync(Identidade pessoa, DadosCartao dados, CancellationToken ct) =>
    ConfirmarAsync(pessoa, dados.Chave, dados, async (conexao, token) =>
    {
      await GravarAsync(conexao, dados.VersaoEsperada == 0 ? """
        INSERT INTO financeiro.cartoes(id,versao,nome,limite_centavos,arquivado)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING
        """ : """
        UPDATE financeiro.cartoes SET versao=$2,nome=$3,limite_centavos=$4,arquivado=$5
        WHERE id=$1 AND versao=$2-1
        """, token, dados.Id, dados.VersaoEsperada + 1, dados.Nome, dados.LimiteCentavos, dados.Arquivado);
      await ValidarTotalAsync(conexao, "SELECT sum(limite_centavos) FROM financeiro.cartoes", token);
      return (dados.Id, dados.VersaoEsperada + 1);
    }, ct);

  public Task<Recibo> SalvarAsync(Identidade pessoa, DadosFixo dados, CancellationToken ct) =>
    ConfirmarAsync(pessoa, dados.Chave, dados, async (conexao, token) =>
    {
      await GravarAsync(conexao, dados.VersaoEsperada == 0 ? """
        INSERT INTO financeiro.fixos(id,versao,dia,fim) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING
        """ : """
        UPDATE financeiro.fixos SET versao=$2,dia=$3,fim=$4 WHERE id=$1 AND versao=$2-1
        """, token, dados.Id, dados.VersaoEsperada + 1, dados.Dia, dados.Fim);
      await GravarAsync(conexao, """
        INSERT INTO financeiro.condicoes(fixo,inicio,descricao,categoria,centavos)
        VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (usuario,fixo,inicio) DO UPDATE SET descricao=excluded.descricao,
          categoria=excluded.categoria, centavos=excluded.centavos
        """, token, dados.Id, dados.Inicio, dados.Descricao, dados.Categoria, dados.Centavos);
      await ValidarTotalAsync(conexao, """
        SELECT sum(maximo) FROM (SELECT max(centavos) AS maximo FROM financeiro.condicoes GROUP BY fixo) historico
        """, token);
      return (dados.Id, dados.VersaoEsperada + 1);
    }, ct);

  public Task<Recibo> SalvarAsync(Identidade pessoa, Plano dados, CancellationToken ct) =>
    ConfirmarAsync(pessoa, dados.Chave, PlanoCanonico(dados), async (conexao, token) =>
    {
      await GravarAsync(conexao, dados.VersaoEsperada == 0 ? """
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

  private static async Task GravarAsync(NpgsqlConnection conexao, string sql, CancellationToken ct,
    params object?[] parametros)
  {
    await using var cmd = new NpgsqlCommand(sql, conexao);
    foreach (var valor in parametros) cmd.Parameters.AddWithValue(valor ?? DBNull.Value);
    if (await cmd.ExecuteNonQueryAsync(ct) != 1) throw new VersaoDivergente();
  }

  private static async Task ValidarTotalAsync(NpgsqlConnection conexao, string sql, CancellationToken ct)
  {
    await using var cmd = new NpgsqlCommand(sql, conexao);
    if (await cmd.ExecuteScalarAsync(ct) is decimal total && total > Dinheiro.LimiteCentavos)
      throw new RegraInvalida();
  }
}
