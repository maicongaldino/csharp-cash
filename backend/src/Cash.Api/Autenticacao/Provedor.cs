using Cash.Application;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using System.Text.Json.Serialization;

namespace Cash.Api;

public sealed class Provedor(HttpClient cliente, IConfiguration config, IOptionsMonitor<JwtBearerOptions> opcoes) : IProvedorIdentidade
{
  public Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken ct) =>
    SolicitarAsync("password", new { email, password = senha }, ct);
  public Task<Credencial?> RenovarAsync(string token, CancellationToken ct) =>
    SolicitarAsync("refresh_token", new { refresh_token = token }, ct);

  private async Task<Credencial?> SolicitarAsync(string fluxo, object corpo, CancellationToken ct)
  {
    var jwt = opcoes.Get("Bearer");
    if (!Uri.TryCreate(jwt.Authority, UriKind.Absolute, out var emissor) || emissor.Scheme != "https"
       || string.IsNullOrEmpty(config["Auth:PublicKey"])) return null;
    using var pedido = new HttpRequestMessage(HttpMethod.Post, emissor.AbsoluteUri.TrimEnd('/') + "/token?grant_type=" + fluxo);
    pedido.Headers.Add("apikey", config["Auth:PublicKey"]);
    pedido.Content = JsonContent.Create(corpo);
    using var resposta = await cliente.SendAsync(pedido, ct);
    if (!resposta.IsSuccessStatusCode) return null;
    var tokens = await resposta.Content.ReadFromJsonAsync<Tokens>(ct);
    if (string.IsNullOrWhiteSpace(tokens?.Refresh) || string.IsNullOrWhiteSpace(tokens.Access)) return null;
    var metadados = await jwt.ConfigurationManager!.GetConfigurationAsync(ct);
    var parametros = jwt.TokenValidationParameters.Clone();
    parametros.IssuerSigningKeys = metadados.SigningKeys;
    var resultado = await new JsonWebTokenHandler().ValidateTokenAsync(tokens.Access, parametros);
    if (!resultado.IsValid || !Entrada.TokenDoAmbiente(resultado.SecurityToken, jwt.Authority)) return null;
    var id = Identidade.Criar(resultado.ClaimsIdentity.FindFirst("sub")?.Value, resultado.ClaimsIdentity.FindFirst("session_id")?.Value);
    return id == null ? null : new(id, tokens.Refresh);
  }

  private sealed record Tokens([property: JsonPropertyName("access_token")] string Access,
    [property: JsonPropertyName("refresh_token")] string Refresh);
}
