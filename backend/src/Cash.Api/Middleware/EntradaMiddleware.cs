using Cash.Api.Authentication;
using Cash.Api.Hubs;
using Microsoft.AspNetCore.HttpOverrides;

namespace Cash.Api.Middleware;

/// <summary>
/// Middleware inicial que reconhece terminação TLS de proxy reverso, aplica <c>Cache-Control: no-store</c>,
/// valida origem do hub WebSocket, bloqueia credenciais ambíguas e traduz falhas transitórias de dependência externa para HTTP 503.
/// </summary>
internal static class EntradaMiddleware
{
    /// <summary>
    /// Adiciona o middleware inicial de proteção de entrada e tradução de indisponibilidade de infraestrutura.
    /// </summary>
    /// <param name="app">Aplicação HTTP em construção.</param>
    /// <param name="ehIndisponibilidadeDeBanco">Predicado fornecido na raiz de composição para identificar falhas de banco.</param>
    internal static void UseEntrada(
        this WebApplication app,
        Func<Exception, bool> ehIndisponibilidadeDeBanco)
    {
        var opcoesEncaminhamento = new ForwardedHeadersOptions {
            ForwardedHeaders = ForwardedHeaders.XForwardedProto,
            ForwardLimit = 1
        };
        opcoesEncaminhamento.KnownIPNetworks.Clear();
        opcoesEncaminhamento.KnownProxies.Clear();

        app.UseForwardedHeaders(opcoesEncaminhamento);

        app.Use(async (contexto, proximo) =>
        {
            contexto.Response.Headers.CacheControl = "no-store";

            if (!OrigemDoHubPermitida(contexto.Request, app.Configuration))
            {
                contexto.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }

            if (PoliticaDeEntrada.Ambigua(contexto.Request))
            {
                contexto.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return;
            }

            try
            {
                await proximo();
            }
            catch (Exception erro) when (!contexto.Response.HasStarted && EhIndisponibilidade(erro, ehIndisponibilidadeDeBanco))
            {
                contexto.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            }
        });
    }

    private static bool OrigemDoHubPermitida(HttpRequest request, IConfiguration configuracao)
    {
        if (!request.Path.StartsWithSegments(AvisosHub.Caminho))
        {
            return true;
        }

        var exigeVerificacaoDeOrigem =
            request.Headers.ContainsKey("Origin")
            || PoliticaDeEntrada.Esquema(request) == PoliticaDeEntrada.EsquemaWeb;

        if (!exigeVerificacaoDeOrigem)
        {
            return true;
        }

        var origem = request.Headers.Origin.ToString();
        return !string.IsNullOrEmpty(origem) && origem == configuracao["Auth:OrigemWeb"];
    }

    private static bool EhIndisponibilidade(Exception erro, Func<Exception, bool> ehIndisponibilidadeDeBanco) =>
        ehIndisponibilidadeDeBanco(erro)
        || erro is HttpRequestException or TimeoutException or TaskCanceledException;
}
