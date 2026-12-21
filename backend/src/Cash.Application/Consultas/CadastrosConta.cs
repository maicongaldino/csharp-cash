namespace Cash.Application;

/// <summary>Reúne planejamento, cartões e vigências lidos na mesma revisão.</summary>
public sealed record CadastrosConta(Guid Geracao, long Revisao, PlanoConta? Planejamento,
  IReadOnlyList<CartaoConta> Cartoes, IReadOnlyList<FixoConta> Condicoes);
