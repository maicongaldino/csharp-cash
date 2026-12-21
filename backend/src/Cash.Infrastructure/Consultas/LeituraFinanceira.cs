using Cash.Application;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Cash.Infrastructure;

public sealed class LeituraFinanceira(TransacaoDoUsuario transacao) : ILeituraFinanceira
{
  private static Banco Abrir(NpgsqlConnection conexao) =>
    new(new DbContextOptionsBuilder<Banco>().UseNpgsql(conexao).Options);

  public Task<Recibo?> ReciboAsync(Identidade pessoa, Guid chave, CancellationToken ct) =>
    transacao.ExecutarAsync(pessoa, async (conexao, token) =>
    {
      await using var banco = Abrir(conexao);
      return await banco.Database.SqlQuery<Recibo>($"""
        SELECT id AS "Id",versao AS "Versao",revisao AS "Revisao"
        FROM financeiro.recibos WHERE chave={chave}
        """).SingleOrDefaultAsync(token);
    }, ct);

  private sealed record Estado(Guid Geracao, long Revisao);
  private sealed record Totais(long Receitas, long Despesas, long Quantidade);

  private static async Task<Estado> EstadoAsync(Banco banco, CancellationToken ct) =>
    await banco.Database.SqlQuery<Estado>($"""
      SELECT geracao AS "Geracao", revisao AS "Revisao" FROM financeiro.revisoes
      """).SingleOrDefaultAsync(ct) ?? new Estado(Guid.Empty, 0);

  public Task<CadastrosConta?> CadastrosAsync(Identidade pessoa,
    Func<Guid, long, bool> atualizado, CancellationToken ct) =>
    transacao.ExecutarAsync<CadastrosConta?>(pessoa, async (conexao, token) =>
    {
      await using var banco = Abrir(conexao);
      var estado = await EstadoAsync(banco, token);
      if (atualizado(estado.Geracao, estado.Revisao)) return null;
      var plano = await banco.Database.SqlQuery<PlanoConta>($"""
        SELECT id AS "Id",versao AS "Versao",renda AS "RendaCentavos",guardado AS "GuardadoCentavos",
          objetivo AS "ObjetivoCentavos",percentual AS "Percentual",nome AS "NomeObjetivo" FROM financeiro.planos
        """).SingleOrDefaultAsync(token);
      var cartoes = await banco.Database.SqlQuery<CartaoConta>($"""
        SELECT id AS "Id",versao AS "Versao",nome AS "Nome",arquivado AS "Arquivado",
          limite_centavos AS "LimiteCentavos" FROM financeiro.cartoes ORDER BY nome,id
        """).ToListAsync(token);
      var fixos = await banco.Database.SqlQuery<FixoConta>($"""
        SELECT f.id AS "Id",f.versao AS "Versao",c.descricao AS "Descricao",c.categoria AS "Categoria",
          f.dia::integer AS "Dia",c.centavos AS "Centavos",c.inicio AS "Inicio",f.fim AS "Fim"
        FROM financeiro.fixos f JOIN financeiro.condicoes c ON (f.usuario,f.id)=(c.usuario,c.fixo)
        ORDER BY f.id,c.inicio
        """).ToListAsync(token);
      return new(estado.Geracao, estado.Revisao, plano, cartoes, fixos);
    }, ct, System.Data.IsolationLevel.RepeatableRead);

  public Task<Historico?> HistoricoAsync(Identidade pessoa, int pagina, int tamanho,
    Func<Guid, long, bool> atualizado, CancellationToken ct) =>
    transacao.ExecutarAsync<Historico?>(pessoa, async (conexao, token) =>
    {
      await using var banco = Abrir(conexao);
      var estado = await EstadoAsync(banco, token);
      if (atualizado(estado.Geracao, estado.Revisao)) return null;
      var totais = await banco.Database.SqlQuery<Totais>($"""
        SELECT coalesce(sum(centavos) FILTER (WHERE tipo='receita'),0)::bigint AS "Receitas",
          coalesce(sum(centavos) FILTER (WHERE tipo='despesa'),0)::bigint AS "Despesas",
          count(*) AS "Quantidade" FROM financeiro.transacoes
        """).SingleAsync(token);
      var itens = await banco.Database.SqlQuery<Movimento>($"""
        SELECT id AS "Id",versao AS "Versao",tipo AS "Tipo",descricao AS "Descricao",
          categoria AS "Categoria",centavos AS "Centavos",data AS "Data",meio AS "Meio",
          cartao AS "Cartao",fixo AS "Fixo",competencia AS "Competencia"
        FROM financeiro.transacoes ORDER BY data DESC,id DESC LIMIT {tamanho} OFFSET {((long)pagina - 1) * tamanho}
        """).ToListAsync(token);
      return new(estado.Geracao, estado.Revisao, totais.Receitas, totais.Despesas, totais.Quantidade, itens);
    }, ct, System.Data.IsolationLevel.RepeatableRead);
}
