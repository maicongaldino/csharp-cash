using Cash.Api.Autenticacao;
using Cash.Application.Contratos.Falhas;
using Microsoft.AspNetCore.Antiforgery;

namespace Cash.Api.Endpoints.Filtros;

/// <summary>
/// Valida identidade, exige antiforgery em escritas Web por cookie e traduz exceções financeiras para Problem Details (409, 412 e 422).
/// </summary>
internal sealed class FiltroOperacoesFinanceiras : IEndpointFilter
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
        catch (Conflito)
        {
            return Results.Problem(statusCode: StatusCodes.Status409Conflict, title: "Conflito financeiro");
        }
        catch (VersaoDivergente)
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
