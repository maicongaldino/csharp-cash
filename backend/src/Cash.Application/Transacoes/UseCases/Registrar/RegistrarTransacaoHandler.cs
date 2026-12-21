using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.Exceptions;
using Cash.Application.Contratos.Lancamentos;
using Cash.Application.Contratos.Operacoes;
using Cash.Domain.Entities;

namespace Cash.Application.Transacoes.UseCases.Registrar;

/// <summary>
/// Handler do caso de uso que registra um lançamento financeiro avulso (receita ou despesa).
/// </summary>
public sealed class RegistrarTransacaoHandler(ILancamentoRepository lancamentoRepository, TimeProvider relogio)
{
    /// <summary>
    /// Valida a versão esperada de criação e persiste o lançamento avulso de forma idempotente.
    /// </summary>
    /// <param name="pessoa">Identidade autenticada proprietária da conta.</param>
    /// <param name="entrada">Dados da nova transação.</param>
    /// <param name="cancellationToken">Token de cancelamento da operação.</param>
    /// <returns>Recibo confirmado da operação.</returns>
    public Task<Recibo> ExecutarAsync(
        Identidade pessoa,
        NovaTransacao entrada,
        CancellationToken cancellationToken) =>
        lancamentoRepository.ExecutarAsync(
            pessoa,
            entrada.Chave,
            entrada,
            (_, _) => Task.FromResult(CriarLancamento(entrada)),
            cancellationToken);

    private Lancamento CriarLancamento(NovaTransacao entrada)
    {
        if (entrada.VersaoEsperada != 0)
        {
            throw new VersaoDivergenteException("Novos lançamentos devem informar versão esperada igual a zero.");
        }

        var dataEfetiva = entrada.Data ?? Lancamento.Hoje(relogio);

        return new Lancamento(
            entrada.Id,
            entrada.Tipo,
            entrada.Descricao,
            entrada.Categoria,
            entrada.Centavos,
            dataEfetiva,
            entrada.Meio,
            entrada.Cartao,
            Fixo: null,
            Competencia: null);
    }
}
