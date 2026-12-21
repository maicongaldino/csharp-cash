using Cash.Application;
using Cash.Application.Transacoes;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Cash.Api.Endpoints;

internal static class TransacoesEndpoints
{
  internal static void MapTransacoes(this RouteGroupBuilder api)
  {
    var grupo = api.MapGroup("/transacoes");
    grupo.MapPost("/", RegistrarAsync).ComErrosFinanceiros();
    grupo.MapGet("/", ConsultarAsync).WithTags("Financeiro").Produces<Historico>().Produces(304);
  }

  private static async Task<Ok<Recibo>> RegistrarAsync(
    HttpContext contexto,
    NovaTransacao entrada,
    Registrar handler,
    CancellationToken ct)
  {
    var recibo = await handler.ExecutarAsync(contexto.Pessoa(), entrada, ct);
    return TypedResults.Ok(recibo);
  }

  /// <summary>Pagina o histórico mantendo os totais da conta na mesma revisão.</summary>
  private static async Task<IResult> ConsultarAsync(HttpContext ctx, ILeituraFinanceira leitura,
    CancellationToken ct, int pagina = 1, int tamanho = 50)
  {
    if (pagina < 1 || tamanho is < 1 or > 100) return Results.Problem(statusCode: 422);
    var resultado = await leitura.HistoricoAsync(ctx.Pessoa(), pagina, tamanho,
      ctx.Condicional($"{pagina}-{tamanho}"), ct);
    return resultado is null ? Results.StatusCode(304) : Results.Ok(resultado);
  }
}
