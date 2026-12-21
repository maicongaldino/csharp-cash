namespace Cash.Application.Consultas;

/// <summary>
/// Fotografia consistente de planejamento, cartões e condições de gastos fixos lidos na mesma revisão.
/// </summary>
public sealed record CadastrosConta(
    Guid Geracao,
    long Revisao,
    PlanoConta? Planejamento,
    IReadOnlyList<CartaoConta> Cartoes,
    IReadOnlyList<FixoConta> Condicoes);
