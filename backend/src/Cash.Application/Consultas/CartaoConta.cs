namespace Cash.Application;

public sealed record CartaoConta(Guid Id, long Versao, string Nome, bool Arquivado, long? LimiteCentavos);
