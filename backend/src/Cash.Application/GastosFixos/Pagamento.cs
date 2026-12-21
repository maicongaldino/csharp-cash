namespace Cash.Application.GastosFixos;

/// <summary>
/// Comando de pagamento de uma parcela de gasto fixo identificada pela competência, independente da data efetiva.
/// </summary>
public sealed record Pagamento(
    Guid Chave,
    Guid Id,
    Guid Fixo,
    long VersaoEsperada,
    DateOnly Competencia,
    string Meio,
    DateOnly? Data = null,
    Guid? Cartao = null);
