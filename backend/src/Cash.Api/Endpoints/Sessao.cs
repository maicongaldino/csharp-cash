using Cash.Application;
using Microsoft.AspNetCore.Antiforgery;

namespace Cash.Api.Endpoints;

public static class Sessao
{
  public static void MapSessao(this WebApplication app)
  {
    var grupo = app.MapGroup("/api/sessao").WithTags("Cash.Api").RequireAuthorization();
    grupo.MapGet("/", Consultar);
    grupo.MapPost("/sair", SairAsync);
  }

  /// <summary>Identifica o usuário e fornece proteção antifalsificação para o navegador.</summary>
  private static IResult Consultar(HttpContext contexto, IAntiforgery csrf)
  {
    var web = Entrada.Esquema(contexto.Request) == "Web";
    return Results.Ok(new
    {
      usuario = contexto.User.FindFirst("sub")!.Value,
      antiforgery = web ? csrf.GetAndStoreTokens(contexto).RequestToken : null
    });
  }

  /// <summary>Revoga a sessão atual ou todas as sessões da conta e remove o cookie local.</summary>
  private static async Task<IResult> SairAsync(
    HttpContext contexto,
    IAntiforgery csrf,
    ISessoes sessoes,
    Saida dados,
    CancellationToken ct)
  {
    var web = Entrada.Esquema(contexto.Request) == "Web";
    if (web && !await csrf.IsRequestValidAsync(contexto))
      return Results.Forbid();

    var identidade = contexto.IdentidadeDaSessao();
    if (identidade is null)
      return Results.Unauthorized();

    await sessoes.RevogarAsync(identidade, dados.Todas, ct);
    if (web)
      contexto.Response.Cookies.Delete(Entrada.Cookie, new CookieOptions { Secure = true, Path = "/" });

    return Results.NoContent();
  }

  public sealed record Saida(bool Todas);
}
