using Cash.Application;
using Cash.Application.GastosFixos;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Cash.Api.Endpoints;

internal static class GastosFixosEndpoints
{
  internal static void MapGastosFixos(this RouteGroupBuilder api)
  {
    var grupo = api.MapGroup("/gastos-fixos");
    grupo.MapPost("/", SalvarAsync).ComErrosFinanceiros();
    grupo.MapPost("/pagamentos", PagarAsync).ComErrosFinanceiros();
  }

  private static async Task<Ok<Recibo>> SalvarAsync(
    HttpContext contexto,
    DadosFixo entrada,
    SalvarFixo handler,
    CancellationToken ct)
  {
    var recibo = await handler.ExecutarAsync(contexto.Pessoa(), entrada, ct);
    return TypedResults.Ok(recibo);
  }

  private static async Task<Ok<Recibo>> PagarAsync(
    HttpContext contexto,
    Pagamento entrada,
    RegistrarPagamento handler,
    CancellationToken ct)
  {
    var recibo = await handler.ExecutarAsync(contexto.Pessoa(), entrada, ct);
    return TypedResults.Ok(recibo);
  }
}
