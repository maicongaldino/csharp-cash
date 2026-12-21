namespace Cash.Application;

public sealed record PlanoConta(Guid Id, long Versao, long RendaCentavos, long GuardadoCentavos,
  long ObjetivoCentavos, decimal Percentual, string NomeObjetivo);
