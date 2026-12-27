using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Cash.Api.Authentication;
using Cash.Application.Contracts.Autenticacao;
using Microsoft.AspNetCore.DataProtection;

namespace Cash.Api.Endpoints;

/// <summary>
/// Mapeia o fluxo OAuth 2.0 / PKCE com Google via Supabase Auth preservando cookies HttpOnly do BFF Web.
/// </summary>
internal static class OAuthGoogleEndpoints
{
    private const string PropositoCookieOAuth = "Cash.OAuth.Google.v1";
    private static readonly TimeSpan DuracaoCookieOAuth = TimeSpan.FromMinutes(10);

    private sealed record EstadoOAuth(string State, string VerificadorPkce, string Retorno, DateTimeOffset CriadoEm);

    internal static void Mapear(RouteGroupBuilder grupo)
    {
        grupo.MapGet("/google", IniciarAsync).AllowAnonymous();
        grupo.MapGet("/google/callback", CallbackAsync).AllowAnonymous();
    }

    private static IResult IniciarAsync(
        HttpContext contexto,
        IConfiguration configuracao,
        IDataProtectionProvider protecaoDados,
        string? retorno)
    {
        if (!PoliticaDeEntrada.ProxyValido(contexto.Request, configuracao)
            || contexto.Request.Headers.ContainsKey("Authorization"))
        {
            return Results.StatusCode(StatusCodes.Status403Forbidden);
        }

        if (contexto.User.Identity?.IsAuthenticated == true)
        {
            return Results.Redirect(PoliticaDeEntrada.ValidarRetornoInterno(retorno));
        }

        if (!GoogleHabilitado(configuracao)
            || !TentarObterConfiguracaoOAuth(configuracao, out var emissor, out var origemWeb))
        {
            return Results.Redirect("/entrar?erroOAuth=indisponivel");
        }

        var state = GerarBase64Url(32);
        var verificadorPkce = GerarBase64Url(32);
        var desafioPkce = GerarDesafioS256(verificadorPkce);
        var destinoInterno = PoliticaDeEntrada.ValidarRetornoInterno(retorno);

        var estado = new EstadoOAuth(state, verificadorPkce, destinoInterno, DateTimeOffset.UtcNow);
        var protetor = protecaoDados.CreateProtector(PropositoCookieOAuth);
        var valorProtegido = protetor.Protect(JsonSerializer.Serialize(estado));

        contexto.Response.Cookies.Append(
            PoliticaDeEntrada.CookieOAuth,
            valorProtegido,
            new CookieOptions {
                Secure = true,
                HttpOnly = true,
                SameSite = SameSiteMode.Lax,
                Path = "/",
                MaxAge = DuracaoCookieOAuth
            });

        var callbackUrl = $"{origemWeb}/auth/google/callback?fluxo={Uri.EscapeDataString(state)}";
        var urlAutorizacao =
            $"{emissor.AbsoluteUri.TrimEnd('/')}/authorize"
            + "?provider=google"
            + $"&redirect_to={Uri.EscapeDataString(callbackUrl)}"
            + $"&code_challenge={Uri.EscapeDataString(desafioPkce)}"
            + "&code_challenge_method=S256";

        return Results.Redirect(urlAutorizacao);
    }

    private static async Task<IResult> CallbackAsync(
        HttpContext contexto,
        IConfiguration configuracao,
        IDataProtectionProvider protecaoDados,
        IIdentidadeProvider identidadeProvider,
        ISessaoWebService sessaoWebService,
        IPerfilRepository perfilRepository,
        string? code,
        string? fluxo,
        string? error,
        CancellationToken cancellationToken)
    {
        if (!PoliticaDeEntrada.ProxyValido(contexto.Request, configuracao))
        {
            return Results.StatusCode(StatusCodes.Status403Forbidden);
        }

        var cookieBruto = contexto.Request.Cookies[PoliticaDeEntrada.CookieOAuth];
        LimparCookieOAuth(contexto.Response.Cookies);

        if (!string.IsNullOrWhiteSpace(error))
        {
            var motivo = string.Equals(error, "access_denied", StringComparison.OrdinalIgnoreCase)
                ? "cancelado"
                : "falha";
            return Results.Redirect("/entrar?erroOAuth=" + motivo);
        }

        if (string.IsNullOrWhiteSpace(cookieBruto)
            || string.IsNullOrWhiteSpace(code)
            || string.IsNullOrWhiteSpace(fluxo))
        {
            return Results.Redirect("/entrar?erroOAuth=sessao_expirada");
        }

        var estado = TentarLerEstado(protecaoDados, cookieBruto);
        if (estado is null
            || DateTimeOffset.UtcNow - estado.CriadoEm > DuracaoCookieOAuth
            || !CompararTempoConstante(fluxo, estado.State))
        {
            return Results.Redirect("/entrar?erroOAuth=sessao_expirada");
        }

        var credencial = await identidadeProvider.EntrarComCodigoPkceAsync(
            code,
            estado.VerificadorPkce,
            cancellationToken);
        if (credencial is null)
        {
            return Results.Redirect("/entrar?erroOAuth=falha");
        }

        if (!string.IsNullOrWhiteSpace(credencial.NomeSugerido))
        {
            await perfilRepository.SincronizarNomeInicialAsync(
                credencial.Identidade.Usuario,
                credencial.NomeSugerido,
                cancellationToken);
        }

        var referencia = await sessaoWebService.AbrirAsync(credencial, cancellationToken);
        if (referencia is null)
        {
            return Results.Redirect("/entrar?erroOAuth=falha");
        }

        AutenticacaoEndpoints.DefinirCookieDeSessao(contexto.Response.Cookies, referencia);
        return Results.Redirect(PoliticaDeEntrada.ValidarRetornoInterno(estado.Retorno));
    }

    internal static bool GoogleHabilitado(IConfiguration configuracao) =>
        configuracao.GetValue<bool>("Auth:GoogleHabilitado");

    private static bool TentarObterConfiguracaoOAuth(
        IConfiguration configuracao,
        out Uri emissor,
        out string origemWeb)
    {
        emissor = default!;
        origemWeb = configuracao["Auth:OrigemWeb"] ?? string.Empty;

        if (!Uri.TryCreate(configuracao["Auth:Issuer"], UriKind.Absolute, out var uriEmissor)
            || uriEmissor.Scheme != Uri.UriSchemeHttps)
        {
            return false;
        }

        if (!Uri.TryCreate(origemWeb, UriKind.Absolute, out var uriOrigem)
            || uriOrigem.Scheme != Uri.UriSchemeHttps
            || origemWeb != uriOrigem.GetLeftPart(UriPartial.Authority)
            || uriOrigem.UserInfo.Length != 0)
        {
            return false;
        }

        emissor = uriEmissor;
        return true;
    }

    private static EstadoOAuth? TentarLerEstado(IDataProtectionProvider protecaoDados, string cookieBruto)
    {
        try
        {
            var protetor = protecaoDados.CreateProtector(PropositoCookieOAuth);
            var json = protetor.Unprotect(cookieBruto);
            return JsonSerializer.Deserialize<EstadoOAuth>(json);
        }
        catch (Exception erro) when (erro is CryptographicException or JsonException)
        {
            return null;
        }
    }

    private static void LimparCookieOAuth(IResponseCookies cookies) =>
        cookies.Delete(
            PoliticaDeEntrada.CookieOAuth,
            new CookieOptions {
                Secure = true,
                HttpOnly = true,
                SameSite = SameSiteMode.Lax,
                Path = "/"
            });

    private static string GerarBase64Url(int tamanhoBytes) =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(tamanhoBytes))
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');

    private static string GerarDesafioS256(string verificador) =>
        Convert.ToBase64String(SHA256.HashData(Encoding.ASCII.GetBytes(verificador)))
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');

    private static bool CompararTempoConstante(string recebido, string esperado)
    {
        var bytesRecebidos = Encoding.UTF8.GetBytes(recebido);
        var bytesEsperados = Encoding.UTF8.GetBytes(esperado);
        return bytesRecebidos.Length == bytesEsperados.Length
            && CryptographicOperations.FixedTimeEquals(bytesRecebidos, bytesEsperados);
    }
}
