namespace Cash.Application;

/// <summary>Identifica o registro e a revisão confirmada para uma chave de operação.</summary>
public sealed record Recibo(Guid Id, long Versao, long Revisao);
