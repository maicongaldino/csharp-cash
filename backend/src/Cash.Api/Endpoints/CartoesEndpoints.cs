using Cash.Application;
using Cash.Application.Cartoes;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Cash.Api.Endpoints;

internal static class CartoesEndpoints
{
  internal static void MapCartoes(this RouteGroupBuilder api)
  {
    var grupo = api.MapGroup("/cartoes");
    grupo.MapPost("/", SalvarAsync).ComErrosFinanceiros();
  }

  private static async Task<Ok<Recibo>> SalvarAsync(
    HttpContext contexto,
    DadosCartao entrada,
    SalvarCartao handler,
    CancellationToken ct)
  {
    var recibo = await handler.ExecutarAsync(contexto.Pessoa(), entrada, ct);
    return TypedResults.Ok(recibo);
  }
}
