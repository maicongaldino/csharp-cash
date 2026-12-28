using System.Text.Json;
using System.Text.Json.Serialization;
using Cash.Application.Contracts.Autenticacao;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;

namespace Cash.Api.Authentication;

/// <summary>
/// Provedor HTTP do Supabase Auth que troca credenciais e valida criptograficamente o access token antes de abrir ou renovar a sessão Web.
/// </summary>
public sealed partial class SupabaseAuthProvider(
    HttpClient cliente,
    IConfiguration configuracao,
    IOptionsMonitor<JwtBearerOptions> opcoesJwt) : IIdentidadeProvider
{
    private sealed record TokensResposta(
        [property: JsonPropertyName("access_token")] string Access,
        [property: JsonPropertyName("refresh_token")] string Refresh);

    /// <inheritdoc/>
    public Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken cancellationToken) =>
        SolicitarTokenAsync("password", new {
            email,
            password = senha
        }, cancellationToken);

    /// <inheritdoc/>
    public Task<Credencial?> EntrarComCodigoPkceAsync(
        string codigoAutorizacao,
        string verificadorPkce,
        CancellationToken cancellationToken) =>
        SolicitarTokenAsync("pkce", new {
            auth_code = codigoAutorizacao,
            code_verifier = verificadorPkce
        }, cancellationToken);

    /// <inheritdoc/>
    public Task<Credencial?> EntrarComIdTokenGoogleAsync(
        string idToken,
        string nonce,
        CancellationToken cancellationToken) =>
        SolicitarTokenAsync("id_token", new {
            provider = "google",
            id_token = idToken,
            nonce
        }, cancellationToken);

    /// <inheritdoc/>
    public Task<Credencial?> RenovarAsync(string tokenRenovacao, CancellationToken cancellationToken) =>
        SolicitarTokenAsync("refresh_token", new {
            refresh_token = tokenRenovacao
        }, cancellationToken);

    private async Task<Credencial?> SolicitarTokenAsync(
        string grantType,
        object corpo,
        CancellationToken cancellationToken)
    {
        var jwt = opcoesJwt.Get(PoliticaDeEntrada.EsquemaBearer);
        var chavePublica = configuracao["Auth:PublicKey"];

        if (!Uri.TryCreate(jwt.Authority, UriKind.Absolute, out var emissor)
            || emissor.Scheme != Uri.UriSchemeHttps
            || string.IsNullOrEmpty(chavePublica))
        {
            return null;
        }

        var tokens = await EnviarPedidoDeTokenAsync(emissor, chavePublica, grantType, corpo, cancellationToken);
        if (tokens is null)
        {
            return null;
        }

        var validado = await ValidarAccessTokenComMetadadosAsync(jwt, tokens.Access, cancellationToken);
        return validado is null
            ? null
            : new Credencial(
                validado.Value.Identidade,
                tokens.Refresh,
                validado.Value.NomeSugerido,
                validado.Value.FotoUrlSugerida);
    }

    private async Task<TokensResposta?> EnviarPedidoDeTokenAsync(
        Uri emissor,
        string chavePublica,
        string grantType,
        object corpo,
        CancellationToken cancellationToken)
    {
        var destino = emissor.AbsoluteUri.TrimEnd('/') + "/token?grant_type=" + grantType;
        using var pedido = new HttpRequestMessage(HttpMethod.Post, destino);
        pedido.Headers.Add("apikey", chavePublica);
        pedido.Content = JsonContent.Create(corpo);

        using var resposta = await cliente.SendAsync(pedido, cancellationToken);
        if (!resposta.IsSuccessStatusCode)
        {
            return null;
        }

        var tokens = await resposta.Content.ReadFromJsonAsync<TokensResposta>(cancellationToken);
        if (string.IsNullOrWhiteSpace(tokens?.Refresh) || string.IsNullOrWhiteSpace(tokens.Access))
        {
            return null;
        }

        return tokens;
    }

    private static async Task<Identidade?> ValidarAccessTokenAsync(
        JwtBearerOptions opcoes,
        string accessToken,
        CancellationToken cancellationToken)
    {
        var resultado = await ValidarAccessTokenComMetadadosAsync(opcoes, accessToken, cancellationToken);
        return resultado?.Identidade;
    }

    private static async Task<(Identidade Identidade, string? NomeSugerido, string? FotoUrlSugerida)?> ValidarAccessTokenComMetadadosAsync(
        JwtBearerOptions opcoes,
        string accessToken,
        CancellationToken cancellationToken)
    {
        var metadados = await opcoes.ConfigurationManager!.GetConfigurationAsync(cancellationToken);
        var parametros = opcoes.TokenValidationParameters.Clone();
        parametros.IssuerSigningKeys = metadados.SigningKeys;

        var resultado = await new JsonWebTokenHandler().ValidateTokenAsync(accessToken, parametros);
        if (!resultado.IsValid || !PoliticaDeEntrada.TokenDoAmbiente(resultado.SecurityToken, opcoes.Authority))
        {
            return null;
        }

        var identidade = Identidade.Criar(
            resultado.ClaimsIdentity.FindFirst("sub")?.Value,
            resultado.ClaimsIdentity.FindFirst("session_id")?.Value);
        if (identidade is null)
        {
            return null;
        }

        var jsonMetadados = resultado.ClaimsIdentity.FindFirst("user_metadata")?.Value;
        var nomeSugerido = ExtrairNomeDeMetadados(jsonMetadados);
        var fotoUrlSugerida = ExtrairFotoDeMetadados(jsonMetadados);
        return (identidade, nomeSugerido, fotoUrlSugerida);
    }

    private static string? ExtrairNomeDeMetadados(string? jsonMetadados)
    {
        if (string.IsNullOrWhiteSpace(jsonMetadados))
        {
            return null;
        }

        try
        {
            using var documento = JsonDocument.Parse(jsonMetadados);
            if (documento.RootElement.ValueKind != JsonValueKind.Object)
            {
                return null;
            }

            foreach (var chave in new[] { "nome", "full_name", "name", "given_name" })
            {
                if (documento.RootElement.TryGetProperty(chave, out var elemento)
                    && elemento.ValueKind == JsonValueKind.String)
                {
                    var sugestao = PoliticaNomeUsuario.ExtrairSugestao(elemento.GetString());
                    if (sugestao is not null)
                    {
                        return sugestao;
                    }
                }
            }
        }
        catch (JsonException)
        {
            return null;
        }

        return null;
    }

    private static string? ExtrairFotoDeMetadados(string? jsonMetadados)
    {
        if (string.IsNullOrWhiteSpace(jsonMetadados))
        {
            return null;
        }

        try
        {
            using var documento = JsonDocument.Parse(jsonMetadados);
            if (documento.RootElement.ValueKind != JsonValueKind.Object)
            {
                return null;
            }

            foreach (var chave in new[] { "avatar_url", "picture" })
            {
                if (documento.RootElement.TryGetProperty(chave, out var elemento)
                    && elemento.ValueKind == JsonValueKind.String)
                {
                    var fotoUrl = PoliticaFotoUsuario.Normalizar(elemento.GetString());
                    if (fotoUrl is not null)
                    {
                        return fotoUrl;
                    }
                }
            }
        }
        catch (JsonException)
        {
            return null;
        }

        return null;
    }
}
