using Cash.Application;
using Microsoft.AspNetCore.Antiforgery;

namespace Cash.Api.Endpoints;

public static class Sessao
{
  public static void MapSessao(this WebApplication app)
  {
    var grupo = app.MapGroup("/api/sessao").RequireAuthorization();
    grupo.MapGet("/", (HttpContext ctx, IAntiforgery csrf) => Results.Ok(new
    {
      usuario = ctx.User.FindFirst("sub")!.Value,
      antiforgery = Entrada.Esquema(ctx.Request) == "Web" ? csrf.GetAndStoreTokens(ctx).RequestToken : null
    }));
    grupo.MapPost("/sair", async (HttpContext ctx, IAntiforgery csrf, ISessoes sessoes, Saida dados, CancellationToken ct) =>
    {
      var web = Entrada.Esquema(ctx.Request) == "Web";
      if (web && !await csrf.IsRequestValidAsync(ctx)) return Results.Forbid();
      var identidade = Identidade.Criar(ctx.User.FindFirst("sub")?.Value, ctx.User.FindFirst("session_id")?.Value);
      if (identidade is null) return Results.Unauthorized();
      await sessoes.RevogarAsync(identidade, dados.Todas, ct);
      if (web) ctx.Response.Cookies.Delete(Entrada.Cookie, new CookieOptions { Secure = true, Path = "/" });
      return Results.NoContent();
    });
  }
  public sealed record Saida(bool Todas);
}
