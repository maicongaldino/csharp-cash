namespace Cash.Domain;

/// <summary>Movimento financeiro avulso ou associado a uma parcela de gasto fixo.</summary>
public sealed record Lancamento(Guid Id, string Tipo, string Descricao, string Categoria, long Centavos,
  DateOnly Data, string Meio, Guid? Cartao, Guid? Fixo, DateOnly? Competencia)
{
  private static readonly TimeZoneInfo Fuso = TimeZoneInfo.FindSystemTimeZoneById("America/Sao_Paulo");

  public static DateOnly Hoje(TimeProvider relogio) =>
    DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(relogio.GetUtcNow(), Fuso).DateTime);

  public void Validar(long total)
  {
    RegrasDeCadastro.Categoria(Categoria);
    RegrasDeCadastro.Nome(Descricao, 200);
    if (Id == Guid.Empty || Tipo is not ("receita" or "despesa") ||
        Centavos is <= 0 or > Dinheiro.LimiteCentavos || total > Dinheiro.LimiteCentavos - Centavos ||
        Data == default || Data == DateOnly.MaxValue || Meio is not ("pix" or "dinheiro" or "cartao") ||
        (Meio == "cartao") != Cartao.HasValue || Cartao == Guid.Empty ||
        Fixo.HasValue != Competencia.HasValue || Fixo == Guid.Empty ||
        (Fixo.HasValue && (Tipo != "despesa" || Competencia!.Value.Day != 1 || Competencia == DateOnly.MinValue)))
      throw new RegraInvalida();
  }
}
