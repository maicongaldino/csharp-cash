namespace Cash.Application;

/// <summary>Consulta e revoga sessões Web e Bearer da conta.</summary>
public interface ISessoes
{
  Task<Identidade?> ConsultarAsync(Identidade? bearer, byte[]? referencia, CancellationToken ct);
  Task RevogarAsync(Identidade identidade, bool todas, CancellationToken ct);
}
