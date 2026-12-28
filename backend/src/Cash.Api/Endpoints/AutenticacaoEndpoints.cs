using Cash.Api.Authentication;
using Cash.Api.Endpoints.Contracts;
using Cash.Application.Contracts.Autenticacao;
using Microsoft.AspNetCore.Antiforgery;

namespace Cash.Api.Endpoints;

/// <summary>
/// Mapeia os endpoints BFF Web de emissão de token antiforgery, autenticação por cookie opaco e renovação de sessão.
/// </summary>
public static class AutenticacaoEndpoints
{
    private static readonly TimeSpan DuracaoCookieSessao = TimeSpan.FromHours(12);

    /// <summary>Registra as rotas do grupo <c>/auth</c> preservando as tags OpenAPI da v1.</summary>
    public static void MapAutenticacao(this WebApplication app)
    {
        var grupo = app.MapGroup("/auth").WithTags("Cash.Api");

        grupo.MapGet("/config", ConsultarConfiguracaoPublica).AllowAnonymous();
        grupo.MapGet("/csrf", EmitirTokenAntiforgery).AllowAnonymous();
        grupo.MapPost("/entrar", EntrarAsync).AllowAnonymous();
        OAuthGoogleEndpoints.Mapear(grupo);
        ContaEndpoints.Mapear(grupo);
        grupo.MapPost("/renovar", RenovarAsync).RequireAuthorization();
    }

    private static IResult ConsultarConfiguracaoPublica(
        HttpContext contexto,
        IConfiguration configuracao,
        ITurnstileValidator turnstile)
    {
        if (!PoliticaDeEntrada.ProxyValido(contexto.Request, configuracao))
        {
            return Results.Unauthorized();
        }

        return Results.Ok(new {
            googleHabilitado = OAuthGoogleEndpoints.GoogleHabilitado(configuracao),
            turnstileSiteKey = turnstile.ChavePublica
        });
    }

    private static IResult EmitirTokenAntiforgery(
        HttpContext contexto,
        IConfiguration configuracao,
        IAntiforgery antiforgery)
    {
        if (!PoliticaDeEntrada.ProxyValido(contexto.Request, configuracao))
        {
            return Results.Unauthorized();
        }

        EmitirCookieAntiforgery(contexto, antiforgery);
        return Results.NoContent();
    }

    private static async Task<IResult> EntrarAsync(
        HttpContext contexto,
        IConfiguration configuracao,
        IAntiforgery antiforgery,
        IIdentidadeProvider identidadeProvider,
        ISessaoWebService sessaoWebService,
        IPerfilRepository perfilRepository,
        ControleTentativasLogin controleTentativas,
        ITurnstileValidator turnstile,
        Login login,
        CancellationToken cancellationToken)
    {
        if (!PodeIniciarLoginWeb(contexto, configuracao) || !await antiforgery.IsRequestValidAsync(contexto))
        {
            return Results.StatusCode(StatusCodes.Status403Forbidden);
        }

        if (string.IsNullOrWhiteSpace(login.Email) || string.IsNullOrEmpty(login.Senha))
        {
            return Results.BadRequest();
        }

        var emailNormalizado = login.Email.Trim().ToUpperInvariant();
        var ipCliente = PoliticaDeEntrada.ObterIpClienteConfiavel(contexto.Request, configuracao);

        if (turnstile.Habilitado && controleTentativas.ExigeCaptcha(emailNormalizado, ipCliente))
        {
            if (string.IsNullOrWhiteSpace(login.CaptchaToken))
            {
                return Results.BadRequest(new {
                    codigo = "captcha_obrigatorio",
                    captchaObrigatorio = true
                });
            }

            var captchaValido = await turnstile.ValidarAsync(
                login.CaptchaToken,
                ipCliente,
                "login",
                cancellationToken);
            if (!captchaValido)
            {
                return Results.BadRequest(new {
                    codigo = "captcha_invalido",
                    captchaObrigatorio = true
                });
            }
        }

        var credencial = await identidadeProvider.EntrarAsync(login.Email, login.Senha, cancellationToken);
        if (credencial is null)
        {
            var captchaObrigatorio = turnstile.Habilitado
                && controleTentativas.RegistrarFalha(emailNormalizado, ipCliente);
            return Results.Json(
                new {
                    codigo = "credenciais_invalidas",
                    captchaObrigatorio
                },
                statusCode: StatusCodes.Status401Unauthorized);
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
            return Results.Unauthorized();
        }

        controleTentativas.LimparSucesso(emailNormalizado);
        DefinirCookieDeSessao(contexto.Response.Cookies, referencia);
        return Results.NoContent();
    }

    private static async Task<IResult> RenovarAsync(
        HttpContext contexto,
        IAntiforgery antiforgery,
        ISessaoWebService sessaoWebService,
        CancellationToken cancellationToken)
    {
        if (PoliticaDeEntrada.Esquema(contexto.Request) != PoliticaDeEntrada.EsquemaWeb
            || !await antiforgery.IsRequestValidAsync(contexto))
        {
            return Results.Forbid();
        }

        var identidade = contexto.IdentidadeDaSessao();
        if (identidade is null || !await sessaoWebService.RenovarAsync(identidade, cancellationToken))
        {
            return Results.Unauthorized();
        }

        return Results.NoContent();
    }

    internal static bool PodeIniciarLoginWeb(HttpContext contexto, IConfiguration configuracao) =>
        PoliticaDeEntrada.ProxyValido(contexto.Request, configuracao)
        && !contexto.Request.Headers.ContainsKey("Authorization")
        && contexto.User.Identity?.IsAuthenticated != true;

    internal static void DefinirCookieDeSessao(IResponseCookies cookies, string referencia) =>
        cookies.Append(
            PoliticaDeEntrada.CookieSessao,
            referencia,
            new CookieOptions {
                Secure = true,
                HttpOnly = true,
                SameSite = SameSiteMode.Lax,
                Path = "/",
                MaxAge = DuracaoCookieSessao
            });

    private static void EmitirCookieAntiforgery(HttpContext contexto, IAntiforgery antiforgery)
    {
        var token = antiforgery.GetAndStoreTokens(contexto).RequestToken!;
        contexto.Response.Cookies.Append(
            "XSRF-TOKEN",
            token,
            new CookieOptions {
                Secure = true,
                SameSite = SameSiteMode.Strict,
                Path = "/"
            });
    }
}
