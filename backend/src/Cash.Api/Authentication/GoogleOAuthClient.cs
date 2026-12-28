using System.Text.Json;
using System.Text.Json.Serialization;

namespace Cash.Api.Authentication;

/// <summary>
/// Cliente HTTP responsável por trocar o código de autorização OAuth 2.0 / PKCE diretamente no endpoint de token do Google.
/// </summary>
public sealed class GoogleOAuthClient(
    HttpClient cliente,
    IConfiguration configuracao) : IGoogleOAuthClient
{
    private const string UrlTokenGoogle = "https://oauth2.googleapis.com/token";

    private sealed record RespostaTokenGoogle(
        [property: JsonPropertyName("id_token")] string? IdToken);

    /// <inheritdoc/>
    public async Task<string?> TrocarCodigoPorIdTokenAsync(
        string codigoAutorizacao,
        string verificadorPkce,
        string redirectUri,
        CancellationToken cancellationToken)
    {
        var clientId = configuracao["Auth:GoogleClientId"]?.Trim();
        var clientSecret = configuracao["Auth:GoogleClientSecret"]?.Trim();

        if (string.IsNullOrWhiteSpace(clientId)
            || string.IsNullOrWhiteSpace(clientSecret)
            || string.IsNullOrWhiteSpace(codigoAutorizacao)
            || string.IsNullOrWhiteSpace(verificadorPkce)
            || string.IsNullOrWhiteSpace(redirectUri))
        {
            return null;
        }

        var formulario = new List<KeyValuePair<string, string>>(6) {
            new("code", codigoAutorizacao),
            new("client_id", clientId),
            new("client_secret", clientSecret),
            new("redirect_uri", redirectUri),
            new("grant_type", "authorization_code"),
            new("code_verifier", verificadorPkce)
        };

        try
        {
            using var conteudo = new FormUrlEncodedContent(formulario);
            using var resposta = await cliente.PostAsync(UrlTokenGoogle, conteudo, cancellationToken);
            if (!resposta.IsSuccessStatusCode)
            {
                return null;
            }

            var dados = await resposta.Content.ReadFromJsonAsync<RespostaTokenGoogle>(cancellationToken);
            return string.IsNullOrWhiteSpace(dados?.IdToken) ? null : dados.IdToken;
        }
        catch (Exception erro) when (erro is HttpRequestException or TaskCanceledException or JsonException)
        {
            return null;
        }
    }
}
