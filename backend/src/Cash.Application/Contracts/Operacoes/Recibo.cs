namespace Cash.Application.Contracts.Operacoes;

/// <summary>
/// Identifica o registro gravado, sua nova versão e a revisão confirmada para uma chave de idempotência.
/// </summary>
/// <param name="Id">Identificador do registro afetado.</param>
/// <param name="Versao">Versão confirmada do registro.</param>
/// <param name="Revisao">Revisão monotonicamente crescente da conta após o commit.</param>
public sealed record Recibo(Guid Id, long Versao, long Revisao);
