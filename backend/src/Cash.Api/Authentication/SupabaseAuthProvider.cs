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

        var identidade = await ValidarAccessTokenAsync(jwt, tokens.Access, cancellationToken);
        return identidade is null ? null : new Credencial(identidade, tokens.Refresh);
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
        var metadados = await opcoes.ConfigurationManager!.GetConfigurationAsync(cancellationToken);
        var parametros = opcoes.TokenValidationParameters.Clone();
        parametros.IssuerSigningKeys = metadados.SigningKeys;

        var resultado = await new JsonWebTokenHandler().ValidateTokenAsync(accessToken, parametros);
        if (!resultado.IsValid || !PoliticaDeEntrada.TokenDoAmbiente(resultado.SecurityToken, opcoes.Authority))
        {
            return null;
        }

        return Identidade.Criar(
            resultado.ClaimsIdentity.FindFirst("sub")?.Value,
            resultado.ClaimsIdentity.FindFirst("session_id")?.Value);
    }
}
