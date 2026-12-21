namespace Cash.Application;

public sealed record FixoConta(Guid Id, long Versao, string Descricao, string Categoria, int Dia,
  long Centavos, DateOnly Inicio, DateOnly? Fim);
