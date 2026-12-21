namespace Cash.Application.Consultas;

/// <summary>
/// Projeção de leitura de um cartão da conta.
/// </summary>
public sealed record CartaoConta(
    Guid Id,
    long Versao,
    string Nome,
    bool Arquivado,
    long? LimiteCentavos);
