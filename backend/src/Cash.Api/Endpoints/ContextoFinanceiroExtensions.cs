using Cash.Application.Contracts.Autenticacao;
using Microsoft.Net.Http.Headers;

namespace Cash.Api.Endpoints;

/// <summary>
/// Extensões de apoio para extrair a identidade autenticada e avaliar ETags condicionais nas rotas financeiras.
/// </summary>
internal static class ContextoFinanceiroExtensions
{
    /// <summary>Obtém o usuário e a sessão exclusivamente das claims autenticadas na requisição.</summary>
    internal static Identidade? IdentidadeDaSessao(this HttpContext contexto) =>
        Identidade.Criar(
            contexto.User.FindFirst("sub")?.Value,
            contexto.User.FindFirst("session_id")?.Value);

    /// <summary>Obtém a identidade obrigatória de uma rota autenticada ou falha explicitamente.</summary>
    internal static Identidade ObterPessoaAutenticada(this HttpContext contexto) =>
        contexto.IdentidadeDaSessao() ?? throw new InvalidOperationException("Sessão não validada.");

    /// <summary>
    /// Emite a ETag da representação atual e informa se o cliente já possui a mesma geração e revisão via <c>If-None-Match</c>.
    /// </summary>
    internal static Func<Guid, long, bool> CriarVerificadorCondicional(this HttpContext contexto, string recurso) =>
        (geracao, revisao) =>
        {
            var tag = new EntityTagHeaderValue($"\"v1-{geracao:N}-{revisao}-{recurso}\"");
            contexto.Response.GetTypedHeaders().ETag = tag;

            var cabecalhos = contexto.Request.GetTypedHeaders().IfNoneMatch;
            return cabecalhos?.Any(candidata =>
                candidata.Compare(tag, useStrongComparison: false)
                || candidata.Equals(EntityTagHeaderValue.Any)) == true;
        };
}
