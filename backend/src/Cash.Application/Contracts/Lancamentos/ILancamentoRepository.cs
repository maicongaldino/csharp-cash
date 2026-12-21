using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.Operacoes;
using Cash.Domain.Entities;

namespace Cash.Application.Contracts.Lancamentos;

/// <summary>
/// Coordena idempotência, validação transacional de teto/cartão e persistência de lançamentos no contexto da conta.
/// </summary>
public interface ILancamentoRepository
{
    /// <summary>
    /// Executa a preparação e gravação atômica de um lançamento, avançando revisão e registrando recibo e outbox.
    /// </summary>
    /// <typeparam name="TComando">Tipo do comando usado para compor o hash de idempotência.</typeparam>
    /// <param name="pessoa">Identidade autenticada proprietária da conta.</param>
    /// <param name="chave">Chave de idempotência gerada pelo cliente.</param>
    /// <param name="comando">Comando original enviado pelo cliente.</param>
    /// <param name="preparar">Função executada dentro da transação da conta para construir o lançamento validável.</param>
    /// <param name="cancellationToken">Token de cancelamento da operação.</param>
    /// <returns>Recibo confirmado da operação nova ou previamente registrada.</returns>
    Task<Recibo> ExecutarAsync<TComando>(
        Identidade pessoa,
        Guid chave,
        TComando comando,
        Func<IVigenciaRepository, CancellationToken, Task<Lancamento>> preparar,
        CancellationToken cancellationToken);
}
