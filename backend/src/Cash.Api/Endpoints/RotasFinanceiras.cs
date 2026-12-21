using Cash.Api.Endpoints.Filtros;

namespace Cash.Api.Endpoints;

/// <summary>
/// Agrupa o mapeamento de todos os recursos financeiros da versão v1 sob autenticação e tradução uniforme de erros.
/// </summary>
public static class RotasFinanceiras
{
    /// <summary>Registra o grupo <c>/api/v1</c> com autorização, filtro financeiro e módulos por funcionalidade.</summary>
    public static void MapFinanceiro(this WebApplication app)
    {
        var api = app.MapGroup("/api/v1")
            .WithTags("Cash.Api")
            .RequireAuthorization()
            .AddEndpointFilter<FiltroOperacoesFinanceiras>();

        api.MapCartoes();
        api.MapPlanejamento();
        api.MapGastosFixos();
        api.MapTransacoes();
        api.MapConsultasDaConta();
    }

    /// <summary>Declara no contrato OpenAPI as respostas Problem Details (409, 412 e 422) das escritas financeiras.</summary>
    internal static RouteHandlerBuilder ComErrosFinanceiros(this RouteHandlerBuilder rota) =>
        rota
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status412PreconditionFailed)
            .ProducesProblem(StatusCodes.Status422UnprocessableEntity);
}
