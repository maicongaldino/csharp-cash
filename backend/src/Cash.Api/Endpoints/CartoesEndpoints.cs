using Cash.Application.Cartoes.UseCases.Salvar;
using Cash.Application.Contracts.Operacoes;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Cash.Api.Endpoints;

/// <summary>
/// Endpoints HTTP para manutenção de cartões da conta.
/// </summary>
internal static class CartoesEndpoints
{
    /// <summary>Registra as rotas do recurso <c>/cartoes</c>.</summary>
    internal static void MapCartoes(this RouteGroupBuilder api)
    {
        var grupo = api.MapGroup("/cartoes");
        grupo.MapPost("/", SalvarAsync).ComErrosFinanceiros();
    }

    private static async Task<Ok<Recibo>> SalvarAsync(
        HttpContext contexto,
        DadosCartao entrada,
        SalvarCartaoHandler handler,
        CancellationToken cancellationToken)
    {
        var recibo = await handler.ExecutarAsync(contexto.ObterPessoaAutenticada(), entrada, cancellationToken);
        return TypedResults.Ok(recibo);
    }
}
