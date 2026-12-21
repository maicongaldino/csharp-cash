namespace Cash.Application;

/// <summary>Combina uma página de movimentos com totais calculados sobre a conta inteira.</summary>
public sealed record Historico(Guid Geracao, long Revisao, long ReceitasCentavos, long DespesasCentavos,
  long Quantidade, IReadOnlyList<Movimento> Itens);
