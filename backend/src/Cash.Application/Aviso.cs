namespace Cash.Application;

public sealed record Aviso(string Nome, int Versao, Guid Id, Guid Geracao, long Revisao);
public interface IValidadeSessao
{
  Task<bool> AtivaAsync(Identidade pessoa, CancellationToken ct);
}

public interface INotificador
{
  Task EnviarAsync(Guid usuario, Aviso aviso, CancellationToken ct);
}
