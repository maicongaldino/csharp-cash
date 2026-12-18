using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using Cash.Application;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Cash.Api;

public static class Entrada
{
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
    var prova = config["Auth:Proxy"];
    var cookie = Request.Cookies[Entrada.Cookie];
    if (cookie?.Length != 43 || prova is not { Length: >= 32 } ||
        !CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(prova), Encoding.UTF8.GetBytes(Request.Headers["X-Cash-Proxy"].ToString())))
      return AuthenticateResult.Fail("Entrada inválida");
    var id = await sessoes.ConsultarAsync(null, SHA256.HashData(Encoding.UTF8.GetBytes(cookie)), Context.RequestAborted);
    if (id is null) return AuthenticateResult.Fail("Sessão expirada");
    var claims = new ClaimsIdentity([new Claim("sub", id.Usuario.ToString()), new Claim("session_id", id.Sessao.ToString())], Scheme.Name);
    return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(claims), Scheme.Name));
  }
}
