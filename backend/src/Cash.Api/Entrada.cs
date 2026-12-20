using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using Cash.Application;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Cash.Api;

public static class Entrada
{
  public static bool TokenDoAmbiente(SecurityToken token, string? emissor)
  {
    if (token is not JsonWebToken jwt || string.IsNullOrWhiteSpace(emissor) || jwt.Issuer != emissor)
      return false;

    // A tolerância se aplica somente à emissão. O validador mantém exp e nbf sem folga.
    var agora = DateTime.UtcNow;
    return jwt.IssuedAt <= agora.AddMinutes(2) && jwt.ValidFrom <= agora && jwt.ValidTo > agora &&
      jwt.ValidTo > jwt.IssuedAt && jwt.ValidTo - jwt.IssuedAt <= TimeSpan.FromHours(1);
  }

  public static bool ProxyValido(HttpRequest request, IConfiguration config) =>
    config["Auth:Proxy"] is { Length: >= 32 } prova &&
    CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(prova), Encoding.UTF8.GetBytes(request.Headers["X-Cash-Proxy"].ToString()));
  public const string Cookie = "__Host-cash-session";
  public static string Esquema(HttpRequest request) => request.Cookies.ContainsKey(Cookie) ? "Web" : "Bearer";
  public static bool Ambigua(HttpRequest request) => request.Query.ContainsKey("access_token") ||
      request.Headers.Authorization.Count > 1 || (request.Headers.ContainsKey("Authorization") && Esquema(request) == "Web");
}

public sealed class SessaoWeb(IOptionsMonitor<AuthenticationSchemeOptions> opcoes, ILoggerFactory logs,
    UrlEncoder encoder, IConfiguration config, ISessoes sessoes) : AuthenticationHandler<AuthenticationSchemeOptions>(opcoes, logs, encoder)
{
  protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
  {
    var cookie = Request.Cookies[Entrada.Cookie];
    if (cookie?.Length != 43 || !Entrada.ProxyValido(Request, config))
      return AuthenticateResult.Fail("Entrada inválida");
    var id = await sessoes.ConsultarAsync(null, SHA256.HashData(Encoding.UTF8.GetBytes(cookie)), Context.RequestAborted);
    if (id is null) return AuthenticateResult.Fail("Sessão expirada");
    var claims = new ClaimsIdentity([new Claim("sub", id.Usuario.ToString()), new Claim("session_id", id.Sessao.ToString())], Scheme.Name);
    return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(claims), Scheme.Name));
  }
}
