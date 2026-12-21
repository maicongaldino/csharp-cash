using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using Cash.Application.Contracts.Autenticacao;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Cash.Api.Authentication;

/// <summary>
/// Handler de autenticação Web que exige prova válida do proxy e resolve a identidade pelo hash SHA-256 do cookie opaco.
/// </summary>
public sealed class AutenticacaoWebHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> opcoes,
    ILoggerFactory logs,
    UrlEncoder encoder,
    IConfiguration configuracao,
    ISessaoRepository sessaoRepository) : AuthenticationHandler<AuthenticationSchemeOptions>(opcoes, logs, encoder)
{
    private const int TamanhoCookieBase64Url = 43;

    /// <inheritdoc/>
    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var cookie = Request.Cookies[PoliticaDeEntrada.CookieSessao];
        if (cookie?.Length != TamanhoCookieBase64Url || !PoliticaDeEntrada.ProxyValido(Request, configuracao))
        {
            return AuthenticateResult.Fail("Entrada inválida");
        }

        var hashReferencia = SHA256.HashData(Encoding.UTF8.GetBytes(cookie));
        var identidade = await sessaoRepository.ConsultarPorHashCookieAsync(hashReferencia, Context.RequestAborted);
        if (identidade is null)
        {
            return AuthenticateResult.Fail("Sessão expirada");
        }

        var claims = new ClaimsIdentity(
        [
            new Claim("sub", identidade.Usuario.ToString()),
            new Claim("session_id", identidade.Sessao.ToString())
        ],
        Scheme.Name);

        var ticket = new AuthenticationTicket(new ClaimsPrincipal(claims), Scheme.Name);
        return AuthenticateResult.Success(ticket);
    }
}
