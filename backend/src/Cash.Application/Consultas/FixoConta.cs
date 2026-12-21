namespace Cash.Application.Consultas;

/// <summary>
/// Projeção de leitura de uma condição vigente ou histórica de gasto fixo da conta.
/// </summary>
public sealed record FixoConta(
    Guid Id,
    long Versao,
    string Descricao,
    string Categoria,
    int Dia,
    long Centavos,
    DateOnly Inicio,
    DateOnly? Fim);
