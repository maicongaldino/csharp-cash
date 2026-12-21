using Cash.Application;

namespace Cash.Api.Endpoints;

internal static class ConsultasDaContaEndpoints
{
  internal static void MapConsultasDaConta(this RouteGroupBuilder api)
  {
    api.MapGet("/recibos/{chave:guid}", ConsultarReciboAsync).Produces<Recibo>().Produces(404);
    api.MapGet("/cadastros", ConsultarCadastrosAsync).Produces<CadastrosConta>().Produces(304);
  }

  /// <summary>Consulta uma operação anterior sem repetir a escrita se a resposta original se perdeu.</summary>
  private static async Task<IResult> ConsultarReciboAsync(
    HttpContext contexto, Guid chave, ILeituraFinanceira leitura, CancellationToken ct)
  {
    var recibo = await leitura.ReciboAsync(contexto.Pessoa(), chave, ct);
    return recibo is null ? Results.NotFound() : Results.Ok(recibo);
  }

  private static async Task<IResult> ConsultarCadastrosAsync(
    HttpContext contexto, ILeituraFinanceira leitura, CancellationToken ct)
  {
    var resultado = await leitura.CadastrosAsync(contexto.Pessoa(), contexto.Condicional("cadastros"), ct);
    return resultado is null ? Results.StatusCode(304) : Results.Ok(resultado);
  }
}
