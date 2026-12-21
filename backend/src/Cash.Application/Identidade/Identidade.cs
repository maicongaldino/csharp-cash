namespace Cash.Application;

/// <summary>Vincula a sessão autenticada ao usuário que delimita o acesso aos dados.</summary>
public sealed record Identidade(Guid Usuario, Guid Sessao)
{
  public static Identidade? Criar(string? sub, string? sessao) =>
      Guid.TryParseExact(sub, "D", out var usuario) && usuario != Guid.Empty &&
      Guid.TryParseExact(sessao, "D", out var id) && id != Guid.Empty
          ? new(usuario, id) : null;
}
