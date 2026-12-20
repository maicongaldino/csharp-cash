using Cash.Application;
using Microsoft.AspNetCore.Antiforgery;

namespace Cash.Api.Endpoints;

public static class Autenticacao
{
  public static void MapAutenticacao(this WebApplication app)
  {
    var grupo = app.MapGroup("/auth");
    grupo.MapGet("/csrf", (HttpContext ctx, IConfiguration config, IAntiforgery csrf) =>
    {
      if (!Entrada.ProxyValido(ctx.Request, config)) return Results.Unauthorized();
      EmitirProtecao(ctx, csrf);
      return Results.NoContent();
    }).AllowAnonymous();
    grupo.MapPost("/entrar", async (HttpContext ctx, IConfiguration config, IAntiforgery csrf,
      IProvedor provedor, ISessoesWeb registro, Login login, CancellationToken ct) =>
    {
      if (!Entrada.ProxyValido(ctx.Request, config) || ctx.Request.Headers.ContainsKey("Authorization")
        || ctx.User.Identity?.IsAuthenticated == true || !await csrf.IsRequestValidAsync(ctx)) return Results.StatusCode(403);
      if (string.IsNullOrWhiteSpace(login.Email) || string.IsNullOrEmpty(login.Senha)) return Results.BadRequest();
      var credencial = await provedor.EntrarAsync(login.Email, login.Senha, ct);
      if (credencial is null) return Results.Unauthorized();
      var referencia = await registro.AbrirAsync(credencial, ct);
      if (referencia is null) return Results.Unauthorized();
      ctx.Response.Cookies.Append(Entrada.Cookie, referencia, new CookieOptions
      {
        Secure = true,
        HttpOnly = true,
        SameSite = SameSiteMode.Lax,
        Path = "/",
        MaxAge = TimeSpan.FromHours(12)
      });
      return Results.NoContent();
    }).AllowAnonymous();
    grupo.MapPost("/renovar", async (HttpContext ctx, IAntiforgery csrf, ISessoesWeb registro, CancellationToken ct) =>
    {
      if (Entrada.Esquema(ctx.Request) != "Web" || !await csrf.IsRequestValidAsync(ctx)) return Results.Forbid();
      var id = Identidade.Criar(ctx.User.FindFirst("sub")?.Value, ctx.User.FindFirst("session_id")?.Value);
      if (id == null || !await registro.RenovarAsync(id, ct)) return Results.Unauthorized();
      return Results.NoContent();
    }).RequireAuthorization();
  }

  public static void EmitirProtecao(HttpContext ctx, IAntiforgery csrf) =>
    ctx.Response.Cookies.Append("XSRF-TOKEN", csrf.GetAndStoreTokens(ctx).RequestToken!,
      new CookieOptions { Secure = true, SameSite = SameSiteMode.Strict, Path = "/" });

  public sealed record Login(string Email, string Senha);
}
