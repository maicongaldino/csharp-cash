namespace Cash.Application;

/// <summary>Encaminha um aviso apenas às sessões válidas da conta.</summary>
public interface INotificador
{
  Task EnviarAsync(Guid usuario, Aviso aviso, CancellationToken ct);
}
