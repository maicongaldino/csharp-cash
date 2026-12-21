using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using Cash.Application;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Cash.Api;

/// <summary>Valida a prova do proxy e resolve a sessão pelo hash do cookie opaco.</summary>
public sealed class AutenticadorWeb(IOptionsMonitor<AuthenticationSchemeOptions> opcoes, ILoggerFactory logs,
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
