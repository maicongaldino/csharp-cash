using Cash.Application.Contratos.Operacoes;
using Cash.Application.GastosFixos.UseCases.Pagar;
using Cash.Application.GastosFixos.UseCases.Salvar;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Cash.Api.Endpoints;

/// <summary>
/// Endpoints HTTP para cadastro de gastos fixos e registro de pagamentos por competência.
/// </summary>
internal static class GastosFixosEndpoints
{
    /// <summary>Registra as rotas do recurso <c>/gastos-fixos</c>.</summary>
    internal static void MapGastosFixos(this RouteGroupBuilder api)
    {
        var grupo = api.MapGroup("/gastos-fixos");
        grupo.MapPost("/", SalvarAsync).ComErrosFinanceiros();
        grupo.MapPost("/pagamentos", PagarAsync).ComErrosFinanceiros();
    }

    private static async Task<Ok<Recibo>> SalvarAsync(
        HttpContext contexto,
        DadosFixo entrada,
        SalvarFixoHandler handler,
        CancellationToken cancellationToken)
    {
        var recibo = await handler.ExecutarAsync(contexto.ObterPessoaAutenticada(), entrada, cancellationToken);
        return TypedResults.Ok(recibo);
    }

    private static async Task<Ok<Recibo>> PagarAsync(
        HttpContext contexto,
        Pagamento entrada,
        RegistrarPagamentoHandler handler,
        CancellationToken cancellationToken)
    {
        var recibo = await handler.ExecutarAsync(contexto.ObterPessoaAutenticada(), entrada, cancellationToken);
        return TypedResults.Ok(recibo);
    }
}
