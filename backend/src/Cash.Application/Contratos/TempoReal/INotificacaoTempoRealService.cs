namespace Cash.Application.Contratos.TempoReal;

/// <summary>
/// Encaminha avisos de atualização apenas às conexões ativas cuja sessão permaneça válida.
/// </summary>
public interface INotificacaoTempoRealService
{
    /// <summary>
    /// Envia o aviso para todas as conexões ativas e válidas do usuário informado, encerrando conexões inválidas.
    /// </summary>
    /// <param name="usuario">Identificador do usuário proprietário da conta alterada.</param>
    /// <param name="aviso">Evento leve de atualização da revisão.</param>
    /// <param name="cancellationToken">Token de cancelamento do envio.</param>
    Task EnviarAsync(Guid usuario, Aviso aviso, CancellationToken cancellationToken);
}
