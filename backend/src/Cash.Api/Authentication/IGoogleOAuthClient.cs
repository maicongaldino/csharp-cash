namespace Cash.Api.Authentication;

/// <summary>
/// Contrato para troca direta de código de autorização OAuth 2.0 / PKCE junto ao Google por ID Token OIDC.
/// </summary>
public interface IGoogleOAuthClient
{
    /// <summary>Troca o código de autorização OAuth 2.0 junto ao Google utilizando PKCE e retorna o ID Token OIDC.</summary>
    /// <param name="codigoAutorizacao">Código de autorização retornado pelo Google no callback.</param>
    /// <param name="verificadorPkce">Verificador PKCE associado à tentativa de login.</param>
    /// <param name="redirectUri">URI de callback exata utilizada na solicitação de autorização.</param>
    /// <param name="cancellationToken">Token de cancelamento da requisição.</param>
    /// <returns>ID Token retornado pelo Google ou <see langword="null"/> em caso de falha ou configuração ausente.</returns>
    Task<string?> TrocarCodigoPorIdTokenAsync(
        string codigoAutorizacao,
        string verificadorPkce,
        string redirectUri,
        CancellationToken cancellationToken);
}
