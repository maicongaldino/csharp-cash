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

        grupo.MapGet("/", ConsultarAsync);
        grupo.MapPut("/perfil", AtualizarPerfilAsync);
        grupo.MapPost("/sair", SairAsync);
        grupo.MapPost("/excluir-conta/solicitar", SolicitarExclusaoAsync);
        grupo.MapPost("/excluir-conta/confirmar", ConfirmarExclusaoAsync);
    }

    private static async Task<IResult> ConsultarAsync(
        HttpContext contexto,
        IAntiforgery antiforgery,
        IPerfilRepository perfilRepository,
        CancellationToken cancellationToken)
    {
        var ehWeb = PoliticaDeEntrada.Esquema(contexto.Request) == PoliticaDeEntrada.EsquemaWeb;
        var identidade = contexto.IdentidadeDaSessao();
        var nome = identidade is null
            ? null
            : await perfilRepository.ConsultarNomeAsync(identidade.Usuario, cancellationToken);

        return Results.Ok(new {
            usuario = contexto.User.FindFirst("sub")!.Value,
            nome,
            antiforgery = ehWeb ? antiforgery.GetAndStoreTokens(contexto).RequestToken : null
        });
    }

    private static async Task<IResult> AtualizarPerfilAsync(
        HttpContext contexto,
        IAntiforgery antiforgery,
        IPerfilRepository perfilRepository,
        AtualizacaoPerfil dados,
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

        if (!PoliticaNomeUsuario.TentarNormalizar(dados.Nome, out var nomeNormalizado))
        {
            return Results.BadRequest();
        }

        await perfilRepository.SalvarNomeAsync(identidade.Usuario, nomeNormalizado, cancellationToken);
        return Results.Ok(new {
            nome = nomeNormalizado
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

    private static async Task<IResult> SolicitarExclusaoAsync(
        HttpContext contexto,
        IAntiforgery antiforgery,
        IContaProvider contaProvider,
        LimiteCodigo limite,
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

        if (!limite.Permitir("excluir:" + identidade.Usuario.ToString("N"), tentativa: false))
        {
            return Results.StatusCode(StatusCodes.Status429TooManyRequests);
        }

        var enviado = await contaProvider.SolicitarExclusaoAsync(identidade.Usuario, cancellationToken);
        return enviado ? Results.Accepted() : Results.StatusCode(StatusCodes.Status429TooManyRequests);
    }

    private static async Task<IResult> ConfirmarExclusaoAsync(
        HttpContext contexto,
        IAntiforgery antiforgery,
        IContaProvider contaProvider,
        ISessaoRepository sessaoRepository,
        LimiteCodigo limite,
        ConfirmacaoExclusao dados,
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

        if (dados.Codigo is not { Length: >= 6 and <= 10 } || !dados.Codigo.All(char.IsAsciiDigit))
        {
            return Results.BadRequest();
        }

        if (!limite.Permitir("excluir:" + identidade.Usuario.ToString("N"), tentativa: true))
        {
            return Results.StatusCode(StatusCodes.Status429TooManyRequests);
        }

        var excluida = await contaProvider.ConfirmarExclusaoAsync(
            identidade,
            dados.Codigo,
            sessaoRepository,
            cancellationToken);
        if (!excluida)
        {
            return Results.BadRequest();
        }

        if (ehWeb)
        {
            contexto.Response.Cookies.Delete(
                PoliticaDeEntrada.CookieSessao,
                new CookieOptions { Secure = true, Path = "/" });
        }

        return Results.NoContent();
    }
}
