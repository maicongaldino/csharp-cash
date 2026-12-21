namespace Cash.Domain;

/// <summary>Período mensal inclusivo em que um valor se aplica à recorrência.</summary>
public sealed record Vigencia(DateOnly Inicio, DateOnly? Fim, long Centavos)
{
  public bool Inclui(DateOnly mes) => mes >= Inicio && (Fim is null || mes <= Fim);
}
