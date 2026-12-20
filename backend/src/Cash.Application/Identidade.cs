namespace Cash.Application;

public sealed record Identidade(Guid Usuario, Guid Sessao)
{
  public static Identidade? Criar(string? sub, string? sessao) =>
      Guid.TryParseExact(sub, "D", out var usuario) && usuario != Guid.Empty &&
      Guid.TryParseExact(sessao, "D", out var id) && id != Guid.Empty
          ? new(usuario, id) : null;
}

public interface ISessoes
{
  Task<Identidade?> ConsultarAsync(Identidade? bearer, byte[]? referencia, CancellationToken ct);
  Task RevogarAsync(Identidade identidade, bool todas, CancellationToken ct);
}
