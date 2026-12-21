using Cash.Application.Consultas;
using Cash.Application.Contratos.Operacoes;
using Cash.Application.Transacoes;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Cash.Api.Endpoints;

/// <summary>
/// Endpoints HTTP para registro de lançamentos avulsos e consulta paginada do histórico financeiro.
/// </summary>
internal static class TransacoesEndpoints
{
    private const int TamanhoMinimoPagina = 1;
    private const int TamanhoMaximoPagina = 100;

    /// <summary>Registra as rotas do recurso <c>/transacoes</c> preservando as tags OpenAPI da v1.</summary>
    internal static void MapTransacoes(this RouteGroupBuilder api)
    {
        var grupo = api.MapGroup("/transacoes");

        grupo.MapPost("/", RegistrarAsync).ComErrosFinanceiros();

        grupo.MapGet("/", ConsultarAsync)
            .WithTags("Financeiro")
            .Produces<Historico>()
            .Produces(StatusCodes.Status304NotModified);
    }

    private static async Task<Ok<Recibo>> RegistrarAsync(
        HttpContext contexto,
        NovaTransacao entrada,
        RegistrarTransacao handler,
        CancellationToken cancellationToken)
    {
        var recibo = await handler.ExecutarAsync(contexto.ObterPessoaAutenticada(), entrada, cancellationToken);
        return TypedResults.Ok(recibo);
    }

    /// <summary>Retorna uma página do histórico com totais agregados da conta na mesma revisão, ou 304 quando inalterado.</summary>
    private static async Task<IResult> ConsultarAsync(
        HttpContext contexto,
        ILeituraFinanceira leitura,
        CancellationToken cancellationToken,
        int pagina = 1,
        int tamanho = 50)
    {
        if (pagina < 1 || tamanho is < TamanhoMinimoPagina or > TamanhoMaximoPagina)
        {
            return Results.Problem(statusCode: StatusCodes.Status422UnprocessableEntity);
        }

        var resultado = await leitura.HistoricoAsync(
            contexto.ObterPessoaAutenticada(),
            pagina,
            tamanho,
            contexto.CriarVerificadorCondicional($"{pagina}-{tamanho}"),
            cancellationToken);

        return resultado is null
            ? Results.StatusCode(StatusCodes.Status304NotModified)
            : Results.Ok(resultado);
    }
}
