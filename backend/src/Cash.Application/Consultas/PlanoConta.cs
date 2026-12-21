namespace Cash.Application.Consultas;

/// <summary>
/// Projeção de leitura do planejamento financeiro único da conta.
/// </summary>
public sealed record PlanoConta(
    Guid Id,
    long Versao,
    long RendaCentavos,
    long GuardadoCentavos,
    long ObjetivoCentavos,
    decimal Percentual,
    string NomeObjetivo);
