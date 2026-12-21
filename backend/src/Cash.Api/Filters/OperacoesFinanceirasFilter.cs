using Cash.Api.Authentication;
using Cash.Api.Endpoints;
using Cash.Application.Contratos.Exceptions;
using Microsoft.AspNetCore.Antiforgery;

namespace Cash.Api.Filters;

/// <summary>
/// Filtro de endpoint que valida identidade, exige antiforgery em verbos mutáveis Web e traduz exceções financeiras para Problem Details (409, 412 e 422).
/// </summary>
internal sealed class OperacoesFinanceirasFilter : IEndpointFilter
{
    /// <inheritdoc/>
    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext chamada,
        EndpointFilterDelegate proximo)
    {
        var contexto = chamada.HttpContext;

        if (contexto.IdentidadeDaSessao() is null)
        {
            return Results.Unauthorized();
        }

        if (ExigeValidacaoAntiforgery(contexto.Request))
        {
            var antiforgery = contexto.RequestServices.GetRequiredService<IAntiforgery>();
            if (!await antiforgery.IsRequestValidAsync(contexto))
            {
                return Results.Problem(statusCode: StatusCodes.Status403Forbidden);
            }
        }

        try
        {
            return await proximo(chamada);
        }
        catch (ConflitoFinanceiroException)
        {
            return Results.Problem(statusCode: StatusCodes.Status409Conflict, title: "Conflito financeiro");
        }
        catch (VersaoDivergenteException)
        {
            return Results.Problem(statusCode: StatusCodes.Status412PreconditionFailed, title: "Versão divergente");
        }
        catch (Exception erro) when (FalhasFinanceiras.RegraViolada(erro))
        {
            return Results.Problem(statusCode: StatusCodes.Status422UnprocessableEntity, title: "Lançamento inválido");
        }
    }

    private static bool ExigeValidacaoAntiforgery(HttpRequest request) =>
        !HttpMethods.IsGet(request.Method)
        && !HttpMethods.IsHead(request.Method)
        && !HttpMethods.IsOptions(request.Method)
        && PoliticaDeEntrada.Esquema(request) == PoliticaDeEntrada.EsquemaWeb;
}
