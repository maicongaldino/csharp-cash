using Cash.Application.Consultas;
using Cash.Application.Contratos.Operacoes;

namespace Cash.Api.Endpoints;

/// <summary>
/// Endpoints HTTP de leitura de recibos de idempotência e snapshot consistente de cadastros da conta.
/// </summary>
internal static class ConsultasDaContaEndpoints
{
    /// <summary>Registra as rotas <c>/recibos/{chave}</c> e <c>/cadastros</c>.</summary>
    internal static void MapConsultasDaConta(this RouteGroupBuilder api)
    {
        api.MapGet("/recibos/{chave:guid}", ConsultarReciboAsync)
            .Produces<Recibo>()
            .Produces(StatusCodes.Status404NotFound);

        api.MapGet("/cadastros", ConsultarCadastrosAsync)
            .Produces<CadastrosConta>()
            .Produces(StatusCodes.Status304NotModified);
    }

    /// <summary>Consulta o recibo de uma operação já confirmada sem repetir a escrita.</summary>
    private static async Task<IResult> ConsultarReciboAsync(
        HttpContext contexto,
        Guid chave,
        ILeituraFinanceira leitura,
        CancellationToken cancellationToken)
    {
        var recibo = await leitura.ReciboAsync(contexto.ObterPessoaAutenticada(), chave, cancellationToken);
        return recibo is null ? Results.NotFound() : Results.Ok(recibo);
    }

    /// <summary>Retorna o snapshot de cadastros da conta ou 304 quando a revisão já está em cache no cliente.</summary>
    private static async Task<IResult> ConsultarCadastrosAsync(
        HttpContext contexto,
        ILeituraFinanceira leitura,
        CancellationToken cancellationToken)
    {
        var resultado = await leitura.CadastrosAsync(
            contexto.ObterPessoaAutenticada(),
            contexto.CriarVerificadorCondicional("cadastros"),
            cancellationToken);

        return resultado is null
            ? Results.StatusCode(StatusCodes.Status304NotModified)
            : Results.Ok(resultado);
    }
}
