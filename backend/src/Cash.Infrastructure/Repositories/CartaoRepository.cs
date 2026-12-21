using Cash.Application.Cartoes;
using Cash.Application.Cartoes.UseCases.Salvar;
using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.Operacoes;
using Cash.Infrastructure.Data;

namespace Cash.Infrastructure.Repositories;

/// <summary>
/// Repositório que persiste criação e edição de cartões com controle otimista de versão e verificação do teto de limites da conta.
/// </summary>
public sealed class CartaoRepository(ConfirmacaoFinanceira confirmacao) : ICartaoRepository
{
    private const string SqlInserirCartao = """
        INSERT INTO financeiro.cartoes (id, versao, nome, limite_centavos, arquivado)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT DO NOTHING
        """;

    private const string SqlAtualizarCartao = """
        UPDATE financeiro.cartoes
        SET versao = $2,
            nome = $3,
            limite_centavos = $4,
            arquivado = $5
        WHERE id = $1
          AND versao = $2 - 1
        """;

    private const string SqlTotalLimites = "SELECT sum(limite_centavos) FROM financeiro.cartoes";

    /// <inheritdoc/>
    public Task<Recibo> SalvarAsync(
        Identidade pessoa,
        DadosCartao dados,
        CancellationToken cancellationToken) =>
        confirmacao.ExecutarAsync(
            pessoa,
            dados.Chave,
            dados,
            async (conexao, token) =>
            {
                var novaVersao = dados.VersaoEsperada + 1;
                var sql = dados.VersaoEsperada == 0 ? SqlInserirCartao : SqlAtualizarCartao;

                await EscritaVersionada.GravarAsync(
                    conexao,
                    sql,
                    token,
                    dados.Id,
                    novaVersao,
                    dados.Nome,
                    dados.LimiteCentavos,
                    dados.Arquivado);

                await EscritaVersionada.ValidarTotalAsync(conexao, SqlTotalLimites, token);
                return (dados.Id, novaVersao);
            },
            cancellationToken);
}
