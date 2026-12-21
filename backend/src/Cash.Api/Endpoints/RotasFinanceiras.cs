using Cash.Application;
using Microsoft.AspNetCore.Antiforgery;

namespace Cash.Api.Endpoints;

public static class RotasFinanceiras
{
  /// <summary>Aplica a mesma autenticação e tradução de falhas a todos os recursos financeiros da v1.</summary>
  public static void MapFinanceiro(this WebApplication app)
  {
    var api = app.MapGroup("/api/v1").WithTags("Cash.Api")
      .RequireAuthorization()
      .AddEndpointFilter(ValidarAsync);

    api.MapCartoes();
    api.MapPlanejamento();
    api.MapGastosFixos();
    api.MapTransacoes();
    api.MapConsultasDaConta();
  }

  internal static RouteHandlerBuilder ComErrosFinanceiros(this RouteHandlerBuilder rota) =>
    rota.ProducesProblem(409).ProducesProblem(412).ProducesProblem(422);

  private static async ValueTask<object?> ValidarAsync(EndpointFilterInvocationContext chamada, EndpointFilterDelegate proximo)
  {
    var ctx = chamada.HttpContext;
    if (ctx.IdentidadeDaSessao() is null) return Results.Unauthorized();
    if (HttpMethods.IsPost(ctx.Request.Method) && Entrada.Esquema(ctx.Request) == "Web" &&
        !await ctx.RequestServices.GetRequiredService<IAntiforgery>().IsRequestValidAsync(ctx))
      return Results.Problem(statusCode: 403);
    try
    {
      return await proximo(chamada);
    }
    catch (Conflito)
    {
      return Results.Problem(statusCode: 409, title: "Conflito financeiro");
    }
    catch (VersaoDivergente)
    {
      return Results.Problem(statusCode: 412, title: "Versão divergente");
    }
    catch (Exception erro) when (FalhasFinanceiras.RegraViolada(erro))
    {
      return Results.Problem(statusCode: 422, title: "Lançamento inválido");
    }
  }
}
