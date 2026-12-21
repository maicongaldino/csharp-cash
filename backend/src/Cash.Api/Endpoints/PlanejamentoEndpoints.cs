using Cash.Application.Contracts.Operacoes;
using Cash.Application.Planejamento.UseCases.Salvar;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Cash.Api.Endpoints;

/// <summary>
/// Endpoints HTTP para manutenção do planejamento financeiro único da conta.
/// </summary>
internal static class PlanejamentoEndpoints
{
    /// <summary>Registra as rotas do recurso <c>/planejamento</c>.</summary>
    internal static void MapPlanejamento(this RouteGroupBuilder api)
    {
        var grupo = api.MapGroup("/planejamento");
        grupo.MapPost("/", SalvarAsync).ComErrosFinanceiros();
    }

    private static async Task<Ok<Recibo>> SalvarAsync(
        HttpContext contexto,
        Plano entrada,
        SalvarPlanoHandler handler,
        CancellationToken cancellationToken)
    {
        var recibo = await handler.ExecutarAsync(contexto.ObterPessoaAutenticada(), entrada, cancellationToken);
        return TypedResults.Ok(recibo);
    }
}
