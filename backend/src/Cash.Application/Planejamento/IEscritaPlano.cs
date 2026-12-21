namespace Cash.Application.Planejamento;

/// <summary>Persiste o planejamento único da conta com valores em centavos.</summary>
public interface IEscritaPlano
{
  Task<Recibo> SalvarAsync(Identidade pessoa, Plano dados, CancellationToken ct);
}
