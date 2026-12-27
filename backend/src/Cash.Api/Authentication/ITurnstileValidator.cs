namespace Cash.Api.Authentication;

/// <summary>
/// Contrato para validação server-side de tokens Cloudflare Turnstile e exposição segura da chave pública.
/// </summary>
public interface ITurnstileValidator
{
    /// <summary>Indica se o Turnstile está ativo e configurado com SiteKey e SecretKey neste ambiente.</summary>
    bool Habilitado
    {
        get;
    }

    /// <summary>Chave pública (<c>SiteKey</c>) segura para exposição ao frontend quando o desafio estiver ativo.</summary>
    string? ChavePublica
    {
        get;
    }

    /// <summary>Valida um token Turnstile junto à Cloudflare com política fail-closed.</summary>
    Task<bool> ValidarAsync(string token, string? ipCliente, string acaoEsperada, CancellationToken cancellationToken);
}
