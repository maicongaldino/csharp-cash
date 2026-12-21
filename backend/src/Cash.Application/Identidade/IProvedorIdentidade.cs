namespace Cash.Application;

/// <summary>Autentica ou renova o acesso junto ao provedor de identidade.</summary>
public interface IProvedorIdentidade
{
  Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken ct);
  Task<Credencial?> RenovarAsync(string token, CancellationToken ct);
}
