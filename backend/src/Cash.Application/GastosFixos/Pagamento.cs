using Cash.Domain;

namespace Cash.Application.GastosFixos;

/// <summary>Identifica a parcela pela competência, independente da data efetiva do pagamento.</summary>
public sealed record Pagamento(Guid Chave, Guid Id, Guid Fixo, long VersaoEsperada,
  DateOnly Competencia, string Meio, DateOnly? Data = null, Guid? Cartao = null);
