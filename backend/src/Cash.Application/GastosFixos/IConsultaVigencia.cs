namespace Cash.Application;

/// <summary>Lê as condições do fixo na mesma transação que registra o pagamento.</summary>
public interface IConsultaVigencia
{
  Task<CondicaoDoFixo?> BuscarAsync(Guid fixo, DateOnly competencia, CancellationToken ct);
}
