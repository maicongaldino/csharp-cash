namespace Cash.Application;

public sealed record Movimento(Guid Id, long Versao, string Tipo, string Descricao, string Categoria,
  long Centavos, DateOnly Data, string Meio, Guid? Cartao, Guid? Fixo, DateOnly? Competencia);
