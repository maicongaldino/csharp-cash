using Cash.Api.Authentication;
using Cash.Api.Endpoints.Contracts;
using Cash.Application.Contracts.Autenticacao;
using Microsoft.AspNetCore.Antiforgery;

namespace Cash.Api.Endpoints;

/// <summary>
/// Mapeia os endpoints de consulta de estado e encerramento de sessão para clientes Web e mobile.
/// </summary>
public static class SessaoEndpoints
{
    /// <summary>Registra as rotas do grupo <c>/api/sessao</c> exigindo autenticação.</summary>
    public static void MapSessao(this WebApplication app)
    {
        var grupo = app.MapGroup("/api/sessao")
            .WithTags("Cash.Api")
            .RequireAuthorization();

        grupo.MapGet("/", Consultar);
        grupo.MapPost("/sair", SairAsync);
    }

    private static IResult Consultar(HttpContext contexto, IAntiforgery antiforgery)
    {
        var ehWeb = PoliticaDeEntrada.Esquema(contexto.Request) == PoliticaDeEntrada.EsquemaWeb;

        return Results.Ok(new {
            usuario = contexto.User.FindFirst("sub")!.Value,
            antiforgery = ehWeb ? antiforgery.GetAndStoreTokens(contexto).RequestToken : null
        });
    }

    private static async Task<IResult> SairAsync(
        HttpContext contexto,
        IAntiforgery antiforgery,
        ISessaoRepository sessaoRepository,
        Saida dados,
        CancellationToken cancellationToken)
    {
        var ehWeb = PoliticaDeEntrada.Esquema(contexto.Request) == PoliticaDeEntrada.EsquemaWeb;
        if (ehWeb && !await antiforgery.IsRequestValidAsync(contexto))
        {
            return Results.Forbid();
        }

        var identidade = contexto.IdentidadeDaSessao();
        if (identidade is null)
        {
            return Results.Unauthorized();
        }

        await sessaoRepository.RevogarAsync(identidade, dados.Todas, cancellationToken);

        if (ehWeb)
        {
            contexto.Response.Cookies.Delete(
                PoliticaDeEntrada.CookieSessao,
                new CookieOptions { Secure = true, Path = "/" });
        }

        return Results.NoContent();
    }
}
