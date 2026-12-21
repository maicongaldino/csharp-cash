namespace Cash.Application;

/// <summary>Informa qual revisão consultar sem transmitir dados financeiros.</summary>
public sealed record Aviso(string Nome, int Versao, Guid Id, Guid Geracao, long Revisao);
