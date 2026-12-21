namespace Cash.Application.Consultas;

/// <summary>
/// Combina uma página de movimentos com os totais agregados sobre todo o histórico da conta na mesma revisão.
/// </summary>
public sealed record Historico(
    Guid Geracao,
    long Revisao,
    long ReceitasCentavos,
    long DespesasCentavos,
    long Quantidade,
    IReadOnlyList<Movimento> Itens);
