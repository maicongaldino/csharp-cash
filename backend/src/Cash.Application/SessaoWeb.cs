namespace Cash.Application;

public sealed record Credencial(Identidade Identidade, string Renovacao);
public interface IProvedor
{
  Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken ct);
  Task<Credencial?> RenovarAsync(string token, CancellationToken ct);
}
public interface IProtecao
{
  byte[] Cifrar(Guid sessao, string valor);
  string Abrir(Guid sessao, byte[] valor);
}
public interface ISessoesWeb
{
  Task<string?> AbrirAsync(Credencial credencial, CancellationToken ct);
  Task<bool> RenovarAsync(Identidade identidade, CancellationToken ct);
}
