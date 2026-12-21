namespace Cash.Application.Contratos.Lancamentos;

/// <summary>
/// Lê e bloqueia as condições de um gasto fixo dentro da mesma transação em que o pagamento é registrado.
/// </summary>
public interface IVigenciaRepository
{
    /// <summary>
    /// Busca a última condição iniciada até a competência informada para o gasto fixo especificado.
    /// </summary>
    /// <param name="fixoId">Identificador do gasto fixo.</param>
    /// <param name="competencia">Primeiro dia do mês da competência paga.</param>
    /// <param name="cancellationToken">Token de cancelamento da operação.</param>
    /// <returns>Condição encontrada ou <see langword="null"/> se o fixo ou a vigência não existirem.</returns>
    Task<CondicaoDoFixo?> BuscarAsync(Guid fixoId, DateOnly competencia, CancellationToken cancellationToken);
}
