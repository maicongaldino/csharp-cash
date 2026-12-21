using Cash.Application;
using Microsoft.Net.Http.Headers;

namespace Cash.Api.Endpoints;

internal static class ContextoFinanceiro
{
  /// <summary>Obtém o usuário e a sessão exclusivamente das credenciais autenticadas.</summary>
  internal static Identidade? IdentidadeDaSessao(this HttpContext contexto) =>
    Identidade.Criar(contexto.User.FindFirst("sub")?.Value, contexto.User.FindFirst("session_id")?.Value);

  internal static Identidade Pessoa(this HttpContext contexto) =>
    contexto.IdentidadeDaSessao() ?? throw new InvalidOperationException("Sessão não validada.");

  /// <summary>Emite a ETag da representação e verifica se o cliente já tem a mesma revisão.</summary>
  internal static Func<Guid, long, bool> Condicional(this HttpContext ctx, string recurso) =>
    (geracao, revisao) =>
    {
      var tag = new EntityTagHeaderValue($"\"v1-{geracao:N}-{revisao}-{recurso}\"");
      ctx.Response.GetTypedHeaders().ETag = tag;
      return ctx.Request.GetTypedHeaders().IfNoneMatch?.Any(t => t.Compare(tag, false) ||
        t.Equals(EntityTagHeaderValue.Any)) == true;
    };
}
