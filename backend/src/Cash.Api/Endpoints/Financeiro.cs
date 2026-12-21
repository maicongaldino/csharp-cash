using Cash.Application;
using Cash.Application.GastosFixos;
using Cash.Application.Transacoes;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.Net.Http.Headers;

namespace Cash.Api.Endpoints;

public static class Financeiro
{
  public static void MapFinanceiro(this WebApplication app)
  {
    var api = app.MapGroup("/api/v1").RequireAuthorization().AddEndpointFilter(ValidarAsync);
    var transacoes = api.MapGroup("/transacoes");
    api.MapGroup("/cartoes").MapPost("/", async (HttpContext ctx, DadosCartao entrada,
      SalvarCartao handler, CancellationToken ct) =>
        TypedResults.Ok(await handler.ExecutarAsync(Pessoa(ctx), entrada, ct)))
      .ProducesProblem(409).ProducesProblem(412).ProducesProblem(422);
    api.MapGroup("/planejamento").MapPost("/", async (HttpContext ctx, Plano entrada,
      SalvarPlano handler, CancellationToken ct) =>
        TypedResults.Ok(await handler.ExecutarAsync(Pessoa(ctx), entrada, ct)))
      .ProducesProblem(409).ProducesProblem(412).ProducesProblem(422);
    var fixos = api.MapGroup("/gastos-fixos");
    fixos.MapPost("/", async (HttpContext ctx, DadosFixo entrada, SalvarFixo handler, CancellationToken ct) =>
      TypedResults.Ok(await handler.ExecutarAsync(Pessoa(ctx), entrada, ct)))
      .ProducesProblem(409).ProducesProblem(412).ProducesProblem(422);
    transacoes.MapPost("/", async (HttpContext ctx, NovaTransacao entrada, Registrar handler, CancellationToken ct) =>
      TypedResults.Ok(await handler.ExecutarAsync(Pessoa(ctx), entrada, ct)))
      .ProducesProblem(409).ProducesProblem(412).ProducesProblem(422);
    fixos.MapPost("/pagamentos",
      async (HttpContext ctx, Pagamento entrada, RegistrarPagamento handler, CancellationToken ct) =>
        TypedResults.Ok(await handler.ExecutarAsync(Pessoa(ctx), entrada, ct)))
      .ProducesProblem(409).ProducesProblem(412).ProducesProblem(422);
    api.MapGet("/recibos/{chave:guid}", async (HttpContext ctx, Guid chave, ILeitura leitura, CancellationToken ct) =>
      await leitura.ReciboAsync(Pessoa(ctx), chave, ct) is { } recibo ? Results.Ok(recibo) : Results.NotFound())
      .Produces<Recibo>().Produces(404);
    transacoes.MapGet("/", ConsultarAsync).Produces<Historico>().Produces(304);
    api.MapGet("/cadastros", async (HttpContext ctx, ILeitura leitura, CancellationToken ct) =>
    {
      var resultado = await leitura.CadastrosAsync(Pessoa(ctx), Condicional(ctx, "cadastros"), ct);
      return resultado is null ? Results.StatusCode(304) : Results.Ok(resultado);
    }).Produces<CadastrosConta>().Produces(304);
  }

  private static Identidade Pessoa(HttpContext ctx) =>
    Identidade.Criar(ctx.User.FindFirst("sub")?.Value, ctx.User.FindFirst("session_id")?.Value)!;

  private static async Task<IResult> ConsultarAsync(HttpContext ctx, ILeitura leitura,
    CancellationToken ct, int pagina = 1, int tamanho = 50)
  {
    if (pagina < 1 || tamanho is < 1 or > 100) return Results.Problem(statusCode: 422);
    var resultado = await leitura.HistoricoAsync(Pessoa(ctx), pagina, tamanho,
      Condicional(ctx, $"{pagina}-{tamanho}"), ct);
    return resultado is null ? Results.StatusCode(304) : Results.Ok(resultado);
  }

  private static Func<Guid, long, bool> Condicional(HttpContext ctx, string recurso) =>
    (geracao, revisao) =>
    {
      var tag = new EntityTagHeaderValue($"\"v1-{geracao:N}-{revisao}-{recurso}\"");
      ctx.Response.GetTypedHeaders().ETag = tag;
      return ctx.Request.GetTypedHeaders().IfNoneMatch?.Any(t => t.Compare(tag, false) ||
        t.Equals(EntityTagHeaderValue.Any)) == true;
    };

  private static async ValueTask<object?> ValidarAsync(EndpointFilterInvocationContext chamada, EndpointFilterDelegate proximo)
  {
    var ctx = chamada.HttpContext;
    if (Pessoa(ctx) is null) return Results.Unauthorized();
    if (HttpMethods.IsPost(ctx.Request.Method) && Entrada.Esquema(ctx.Request) == "Web" &&
        !await ctx.RequestServices.GetRequiredService<IAntiforgery>().IsRequestValidAsync(ctx))
      return Results.Problem(statusCode: 403);
    try { return await proximo(chamada); }
    catch (Conflito) { return Results.Problem(statusCode: 409, title: "Conflito financeiro"); }
    catch (VersaoDivergente) { return Results.Problem(statusCode: 412, title: "Versão divergente"); }
    catch (Exception erro) when (FalhasFinanceiras.RegraViolada(erro))
    {
      return Results.Problem(statusCode: 422, title: "Lançamento inválido");
    }
  }
}
