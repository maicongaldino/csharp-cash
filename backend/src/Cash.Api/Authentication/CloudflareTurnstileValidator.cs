using System.Text.Json;
using System.Text.Json.Serialization;

namespace Cash.Api.Authentication;

/// <summary>
/// Valida tokens Cloudflare Turnstile no servidor via <c>siteverify</c>, verificando sucesso, ação e hostname esperado.
/// </summary>
public sealed class CloudflareTurnstileValidator(
    HttpClient cliente,
    IConfiguration configuracao) : ITurnstileValidator
{
    private const string UrlSiteVerify = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
    private const int TamanhoMaximoToken = 2048;

    private sealed record RespostaSiteVerify(
        [property: JsonPropertyName("success")] bool Success,
        [property: JsonPropertyName("action")] string? Action,
        [property: JsonPropertyName("hostname")] string? Hostname);

    /// <inheritdoc/>
    public bool Habilitado =>
        !string.IsNullOrWhiteSpace(configuracao["Turnstile:SiteKey"])
        && !string.IsNullOrWhiteSpace(configuracao["Turnstile:SecretKey"]);

    /// <inheritdoc/>
    public string? ChavePublica =>
        Habilitado ? configuracao["Turnstile:SiteKey"]!.Trim() : null;

    /// <inheritdoc/>
    public async Task<bool> ValidarAsync(
        string token,
        string? ipCliente,
        string acaoEsperada,
        CancellationToken cancellationToken)
    {
        if (!Habilitado
            || string.IsNullOrWhiteSpace(token)
            || token.Length > TamanhoMaximoToken)
        {
            return false;
        }

        var hostnamesPermitidos = ResolverHostnamesPermitidos();
        if (hostnamesPermitidos.Count == 0)
        {
            return false;
        }

        var segredo = configuracao["Turnstile:SecretKey"]!.Trim();
        var formulario = new List<KeyValuePair<string, string>>(3)
        {
            new("secret", segredo),
            new("response", token.Trim())
        };

        if (!string.IsNullOrWhiteSpace(ipCliente))
        {
            formulario.Add(new("remoteip", ipCliente.Trim()));
        }

        try
        {
            using var conteudo = new FormUrlEncodedContent(formulario);
            using var resposta = await cliente.PostAsync(UrlSiteVerify, conteudo, cancellationToken);
            if (!resposta.IsSuccessStatusCode)
            {
                return false;
            }

            var dados = await resposta.Content.ReadFromJsonAsync<RespostaSiteVerify>(cancellationToken);
            if (dados is null || !dados.Success)
            {
                return false;
            }

            if (!string.IsNullOrWhiteSpace(acaoEsperada)
                && !string.Equals(dados.Action, acaoEsperada, StringComparison.Ordinal))
            {
                return false;
            }

            return !string.IsNullOrWhiteSpace(dados.Hostname)
                && hostnamesPermitidos.Contains(dados.Hostname.Trim());
        }
        catch (Exception erro) when (erro is HttpRequestException or TaskCanceledException or JsonException)
        {
            // Política fail-closed em caso de indisponibilidade, timeout ou resposta inválida.
            return false;
        }
    }

    private HashSet<string> ResolverHostnamesPermitidos()
    {
        var conjunto = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var configurados = configuracao["Turnstile:HostnamesPermitidos"];
        if (!string.IsNullOrWhiteSpace(configurados))
        {
            foreach (var parte in configurados.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                if (!string.IsNullOrWhiteSpace(parte))
                {
                    conjunto.Add(parte);
                }
            }

            return conjunto;
        }

        var origemWeb = configuracao["Auth:OrigemWeb"];
        if (Uri.TryCreate(origemWeb, UriKind.Absolute, out var uri) && !string.IsNullOrWhiteSpace(uri.Host))
        {
            conjunto.Add(uri.Host);
        }

        return conjunto;
    }
}
