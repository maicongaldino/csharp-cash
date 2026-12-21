namespace Cash.Application;

/// <summary>Verifica a sessão sem prolongar sua janela de atividade.</summary>
public interface IValidadeSessao
{
  Task<bool> AtivaAsync(Identidade pessoa, CancellationToken ct);
}
