namespace Cash.Domain;

public static class Dinheiro
{
  public const long LimiteCentavos = 4_503_599_627_370_495;

  public static long Centavos(decimal reais)
  {
    ArgumentOutOfRangeException.ThrowIfNegative(reais);
    return Validar(checked((long)decimal.Round(reais * 100, 0, MidpointRounding.AwayFromZero)));
  }

  public static long Somar(IEnumerable<long> valores) =>
    valores.Aggregate(0L, (total, parcela) => Validar(total + Validar(parcela)));

  private static long Validar(long centavos) => centavos is >= 0 and <= LimiteCentavos
    ? centavos : throw new ArgumentOutOfRangeException(nameof(centavos));

  public static int? MesesParaObjetivo(long renda, long objetivo, long saldo, decimal percentual)
  {
    if (percentual is < 0 or > 100) throw new ArgumentOutOfRangeException(nameof(percentual));
    var restante = Validar(objetivo) - Validar(saldo);
    var aporte = decimal.Round(Validar(renda) * percentual / 100, 0, MidpointRounding.AwayFromZero);
    if (restante <= 0) return 0;
    return aporte == 0 ? null : checked((int)decimal.Ceiling(restante / aporte));
  }
}
