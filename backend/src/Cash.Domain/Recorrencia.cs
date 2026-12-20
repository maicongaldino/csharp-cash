namespace Cash.Domain;

public sealed record Vigencia(DateOnly Inicio, DateOnly? Fim, long Centavos)
{
  public bool Inclui(DateOnly mes) => mes >= Inicio && (Fim is null || mes <= Fim);
}

public sealed record Recorrencia(int Dia, IReadOnlyList<Vigencia> Historico)
{
  public DateOnly Vencimento(DateOnly mes) => new(mes.Year, mes.Month, Math.Min(Dia, DateTime.DaysInMonth(mes.Year, mes.Month)));
  public long? Valor(DateOnly mes) => Historico.SingleOrDefault(v => v.Inclui(mes))?.Centavos;
  public static DateOnly Competencia(DateOnly pagamento, DateOnly? informada) =>
    informada ?? new DateOnly(pagamento.Year, pagamento.Month, 1);
}

public sealed record Cartao(bool Arquivado)
{
  public bool AceitaNovoVinculo => !Arquivado;
}
