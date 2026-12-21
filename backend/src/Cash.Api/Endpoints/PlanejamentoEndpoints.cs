using Cash.Application;
using Cash.Application.Planejamento;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Cash.Api.Endpoints;

internal static class PlanejamentoEndpoints
{
  internal static void MapPlanejamento(this RouteGroupBuilder api)
  {
    var grupo = api.MapGroup("/planejamento");
    grupo.MapPost("/", SalvarAsync).ComErrosFinanceiros();
  }

  private static async Task<Ok<Recibo>> SalvarAsync(
    HttpContext contexto,
    Plano entrada,
    SalvarPlano handler,
    CancellationToken ct)
  {
    var recibo = await handler.ExecutarAsync(contexto.Pessoa(), entrada, ct);
    return TypedResults.Ok(recibo);
  }
}
