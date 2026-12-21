namespace Cash.Application;

/// <summary>Cria e renova sessões Web sem expor a credencial do provedor ao navegador.</summary>
public interface ISessoesWeb
{
  Task<string?> AbrirAsync(Credencial credencial, CancellationToken ct);
  Task<bool> RenovarAsync(Identidade identidade, CancellationToken ct);
}
