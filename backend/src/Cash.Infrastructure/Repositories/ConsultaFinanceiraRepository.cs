using System.Data;
using Cash.Application.Consultas;
using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.Operacoes;
using Cash.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Cash.Infrastructure.Repositories;

/// <summary>
/// Repositório de leitura que executa consultas financeiras projetadas sob contexto RLS da conta,
/// usando <see cref="IsolationLevel.RepeatableRead"/> para manter revisão, itens e agregações consistentes.
/// </summary>
public sealed class ConsultaFinanceiraRepository(TransacaoDoUsuario transacao) : IConsultaFinanceiraRepository
{
    private sealed record EstadoRevisao(Guid Geracao, long Revisao);
    private sealed record TotaisHistorico(long Receitas, long Despesas, long Quantidade);

    /// <inheritdoc/>
    public Task<Recibo?> ReciboAsync(
        Identidade pessoa,
        Guid chave,
        CancellationToken cancellationToken) =>
        transacao.ExecutarAsync(
            pessoa,
            async (conexao, token) =>
            {
                await using var banco = CriarContexto(conexao);
                return await banco.Database.SqlQuery<Recibo>($"""
                    SELECT id AS "Id",
                           versao AS "Versao",
                           revisao AS "Revisao"
                    FROM financeiro.recibos
                    WHERE chave = {chave}
                    """).SingleOrDefaultAsync(token);
            },
            cancellationToken);

    /// <inheritdoc/>
    public Task<CadastrosConta?> CadastrosAsync(
        Identidade pessoa,
        Func<Guid, long, bool> atualizado,
        CancellationToken cancellationToken) =>
        transacao.ExecutarAsync<CadastrosConta?>(
            pessoa,
            async (conexao, token) =>
            {
                await using var banco = CriarContexto(conexao);
                var estado = await ConsultarEstadoAsync(banco, token);

                if (atualizado(estado.Geracao, estado.Revisao))
                {
                    return null;
                }

                var plano = await ConsultarPlanoAsync(banco, token);
                var cartoes = await ConsultarCartoesAsync(banco, token);
                var fixos = await ConsultarFixosAsync(banco, token);

                return new CadastrosConta(estado.Geracao, estado.Revisao, plano, cartoes, fixos);
            },
            cancellationToken,
            IsolationLevel.RepeatableRead);

    /// <inheritdoc/>
    public Task<Historico?> HistoricoAsync(
        Identidade pessoa,
        int pagina,
        int tamanho,
        Func<Guid, long, bool> atualizado,
        CancellationToken cancellationToken) =>
        transacao.ExecutarAsync<Historico?>(
            pessoa,
            async (conexao, token) =>
            {
                await using var banco = CriarContexto(conexao);
                var estado = await ConsultarEstadoAsync(banco, token);

                if (atualizado(estado.Geracao, estado.Revisao))
                {
                    return null;
                }

                var totais = await ConsultarTotaisAsync(banco, token);
                var deslocamento = ((long)pagina - 1) * tamanho;
                var itens = await ConsultarMovimentosAsync(banco, tamanho, deslocamento, token);

                return new Historico(
                    estado.Geracao,
                    estado.Revisao,
                    totais.Receitas,
                    totais.Despesas,
                    totais.Quantidade,
                    itens);
            },
            cancellationToken,
            IsolationLevel.RepeatableRead);

    private static Banco CriarContexto(NpgsqlConnection conexao) =>
        new(new DbContextOptionsBuilder<Banco>().UseNpgsql(conexao).Options);

    private static async Task<EstadoRevisao> ConsultarEstadoAsync(Banco banco, CancellationToken cancellationToken) =>
        await banco.Database.SqlQuery<EstadoRevisao>($"""
            SELECT geracao AS "Geracao",
                   revisao AS "Revisao"
            FROM financeiro.revisoes
            """).SingleOrDefaultAsync(cancellationToken)
        ?? new EstadoRevisao(Guid.Empty, 0);

    private static Task<PlanoConta?> ConsultarPlanoAsync(Banco banco, CancellationToken cancellationToken) =>
        banco.Database.SqlQuery<PlanoConta>($"""
            SELECT id AS "Id",
                   versao AS "Versao",
                   renda AS "RendaCentavos",
                   guardado AS "GuardadoCentavos",
                   objetivo AS "ObjetivoCentavos",
                   percentual AS "Percentual",
                   nome AS "NomeObjetivo"
            FROM financeiro.planos
            """).SingleOrDefaultAsync(cancellationToken);

    private static Task<List<CartaoConta>> ConsultarCartoesAsync(Banco banco, CancellationToken cancellationToken) =>
        banco.Database.SqlQuery<CartaoConta>($"""
            SELECT id AS "Id",
                   versao AS "Versao",
                   nome AS "Nome",
                   arquivado AS "Arquivado",
                   limite_centavos AS "LimiteCentavos"
            FROM financeiro.cartoes
            ORDER BY nome, id
            """).ToListAsync(cancellationToken);

    private static Task<List<FixoConta>> ConsultarFixosAsync(Banco banco, CancellationToken cancellationToken) =>
        banco.Database.SqlQuery<FixoConta>($"""
            SELECT fixos.id AS "Id",
                   fixos.versao AS "Versao",
                   condicoes.descricao AS "Descricao",
                   condicoes.categoria AS "Categoria",
                   fixos.dia::integer AS "Dia",
                   condicoes.centavos AS "Centavos",
                   condicoes.inicio AS "Inicio",
                   fixos.fim AS "Fim"
            FROM financeiro.fixos AS fixos
            JOIN financeiro.condicoes AS condicoes
              ON (fixos.usuario, fixos.id) = (condicoes.usuario, condicoes.fixo)
            ORDER BY fixos.id, condicoes.inicio
            """).ToListAsync(cancellationToken);

    private static Task<TotaisHistorico> ConsultarTotaisAsync(Banco banco, CancellationToken cancellationToken) =>
        banco.Database.SqlQuery<TotaisHistorico>($"""
            SELECT coalesce(sum(centavos) FILTER (WHERE tipo = 'receita'), 0)::bigint AS "Receitas",
                   coalesce(sum(centavos) FILTER (WHERE tipo = 'despesa'), 0)::bigint AS "Despesas",
                   count(*) AS "Quantidade"
            FROM financeiro.transacoes
            """).SingleAsync(cancellationToken);

    private static Task<List<Movimento>> ConsultarMovimentosAsync(
        Banco banco,
        int tamanho,
        long deslocamento,
        CancellationToken cancellationToken) =>
        banco.Database.SqlQuery<Movimento>($"""
            SELECT id AS "Id",
                   versao AS "Versao",
                   tipo AS "Tipo",
                   descricao AS "Descricao",
                   categoria AS "Categoria",
                   centavos AS "Centavos",
                   data AS "Data",
                   meio AS "Meio",
                   cartao AS "Cartao",
                   fixo AS "Fixo",
                   competencia AS "Competencia"
            FROM financeiro.transacoes
            ORDER BY data DESC, id DESC
            LIMIT {tamanho} OFFSET {deslocamento}
            """).ToListAsync(cancellationToken);
}
