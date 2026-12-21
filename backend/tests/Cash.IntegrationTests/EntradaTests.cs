using Microsoft.AspNetCore.DataProtection;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Cash.Application;
using Cash.Api;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using Xunit;

public partial class EntradaTests
{
  private const string Emissor = "https://auth.example.invalid/auth/v1";
  private const string Rota = "/api/sessao/";
  private Identidade pessoa { get; init; } = new(Guid.NewGuid(), Guid.NewGuid());
  private readonly string cookie = Base64UrlEncoder.Encode(RandomNumberGenerator.GetBytes(32));
  private readonly string prova = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));

  private sealed class Registro(Identidade pessoa, string cookie) : ISessoes
  {
    private bool encerrada;
    public bool Indisponivel { get; set; }
    public Task<Identidade?> ConsultarAsync(Identidade? bearer, byte[]? referencia, CancellationToken ct)
    {
      if (Indisponivel) throw new Npgsql.NpgsqlException("indisponível");
      var valida = bearer == pessoa || referencia?.SequenceEqual(SHA256.HashData(Encoding.UTF8.GetBytes(cookie))) == true;
      return Task.FromResult(valida && !encerrada ? pessoa : null);
    }
    public Task RevogarAsync(Identidade identidade, bool todas, CancellationToken ct)
    {
      encerrada = identidade == pessoa;
      return Task.CompletedTask;
    }
  }

  private WebApplicationFactory<Program> Criar(SecurityKey chave, bool indisponivel = false) =>
    new WebApplicationFactory<Program>().WithWebHostBuilder(host =>
    {
      host.UseEnvironment("Testing");
      host.UseSetting("Auth:Issuer", Emissor);
      host.UseSetting("Auth:PublicKey", "publica-sintetica");
      host.UseSetting("Auth:Proxy", prova);
      host.ConfigureServices(servicos =>
      {
        servicos.AddDataProtection().UseEphemeralDataProtectionProvider();
        servicos.AddSingleton<ISessoes>(new Registro(pessoa, cookie) { Indisponivel = indisponivel });
        servicos.PostConfigure<JwtBearerOptions>("Bearer", opcoes =>
        {
          var config = new OpenIdConnectConfiguration { Issuer = Emissor };
          config.SigningKeys.Add(chave);
          opcoes.ConfigurationManager = new StaticConfigurationManager<OpenIdConnectConfiguration>(config);
        });
      });
    });

  private string Token(SecurityKey chave, string emissor = Emissor, int minutos = 5, string audiencia = "authenticated",
    int diferencaSegundos = 0, int duracaoExtra = 0)
  {
    var emissao = DateTime.UtcNow.AddSeconds(diferencaSegundos);
    return new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
    {
      Issuer = emissor,
      Audience = audiencia,
      IssuedAt = emissao.AddSeconds(-duracaoExtra),
      Expires = emissao.AddMinutes(minutos),
      NotBefore = DateTime.UtcNow.AddHours(-1),
      SigningCredentials = new SigningCredentials(chave, SecurityAlgorithms.RsaSha256),
      Claims = new Dictionary<string, object> { { "sub", pessoa.Usuario.ToString() }, { "session_id", pessoa.Sessao.ToString() } }
    });
  }

  [Theory]
  [InlineData(71, 0, HttpStatusCode.OK)]
  [InlineData(180, 0, HttpStatusCode.Unauthorized)]
  [InlineData(-71, 1, HttpStatusCode.Unauthorized)]
  public async Task DuracaoAssinadaIndependeDoRelogioLocal(int diferenca, int extra, HttpStatusCode esperado)
  {
    using var rsa = RSA.Create(2048);
    var chave = new RsaSecurityKey(rsa);
    await using var host = Criar(chave);
    using var cliente = host.CreateClient();
    var token = Token(chave, minutos: 60, diferencaSegundos: diferenca, duracaoExtra: extra);
    cliente.DefaultRequestHeaders.Authorization = new("Bearer", token);
    Assert.Equal(esperado, (await cliente.GetAsync(Rota)).StatusCode);
  }

  [Fact]
  public async Task LoginERenovacaoWebRespeitamValidadeDoBearer()
  {
    using var rsa = RSA.Create(2048);
    var chave = new RsaSecurityKey(rsa);
    await using var host = Criar(chave);
    foreach (var minutos in new[] { 5, 120, -2 })
    {
      using var cliente = new HttpClient(new RespostaToken(Token(chave, minutos: minutos)));
      var provedor = new Provedor(cliente, host.Services.GetRequiredService<IConfiguration>(),
        host.Services.GetRequiredService<IOptionsMonitor<JwtBearerOptions>>());
      var login = await provedor.EntrarAsync("teste@example.invalid", "sintetica", default);
      var renovacao = await provedor.RenovarAsync("anterior", default);
      Assert.Equal(minutos == 5 ? pessoa : null, login?.Identidade);
      Assert.Equal(minutos == 5 ? pessoa : null, renovacao?.Identidade);
    }
  }

  private sealed class RespostaToken(string token) : HttpMessageHandler
  {
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) =>
      Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
      {
        Content = JsonContent.Create(new { access_token = token, refresh_token = "sintetico" })
      });
  }

  [Fact]
  public async Task BearerNaoAceitaOutroAmbienteOuCredenciaisMistas()
  {
    using var rsa = RSA.Create(2048);
    using var outra = RSA.Create(2048);
    var chave = new RsaSecurityKey(rsa);
    await using var host = Criar(chave);
    using var cliente = host.CreateClient();
    Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(Rota)).StatusCode);
    foreach (var token in new[]{"invalido",Token(chave,"https://outro.invalid"),Token(chave,minutos:-2),Token(chave,minutos:120),
      Token(chave,audiencia:"outra"),Token(new RsaSecurityKey(outra))})
    {
      cliente.DefaultRequestHeaders.Authorization = new("Bearer", token);
      Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(Rota)).StatusCode);
    }
    cliente.DefaultRequestHeaders.Authorization = new("Bearer", Token(chave));
    Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync(Rota)).StatusCode);
    Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(Rota + "?access_token=invalido")).StatusCode);
    cliente.DefaultRequestHeaders.Add("Cookie", "__Host-cash-session=" + cookie);
    cliente.DefaultRequestHeaders.Add("X-Cash-Proxy", prova);
    Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(Rota)).StatusCode);
    cliente.DefaultRequestHeaders.Authorization = new("Bearer", "invalido");
    Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(Rota)).StatusCode);
  }

  [Fact]
  public async Task EstadoIndisponivelImpedeAcesso()
  {
    using var rsa = RSA.Create(2048);
    var chave = new RsaSecurityKey(rsa);
    await using var host = Criar(chave, true);
    using var cliente = host.CreateClient();
    cliente.DefaultRequestHeaders.Authorization = new("Bearer", Token(chave));
    Assert.Equal(HttpStatusCode.ServiceUnavailable, (await cliente.GetAsync(Rota)).StatusCode);
  }

  [Fact]
  public async Task WebExigeProxyEAntiforgeryNoLogout()
  {
    using var rsa = RSA.Create(2048);
    await using var host = Criar(new RsaSecurityKey(rsa));
    using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
    cliente.DefaultRequestHeaders.Add("Cookie", "__Host-cash-session=" + cookie);
    Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(Rota)).StatusCode);
    cliente.DefaultRequestHeaders.Add("X-Cash-Proxy", prova);
    var resultado = await cliente.GetAsync(Rota);
    var texto = await resultado.Content.ReadAsStringAsync();
    Assert.True(resultado.IsSuccessStatusCode, texto.Split('\n')[0]);
    var resposta = JsonSerializer.Deserialize<JsonElement>(texto);
    var corpo = new { todas = false };
    Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsJsonAsync(Rota + "sair", corpo)).StatusCode);
    cliente.DefaultRequestHeaders.Add("X-XSRF-TOKEN", resposta.GetProperty("antiforgery").GetString());
    Assert.Equal(HttpStatusCode.NoContent, (await cliente.PostAsJsonAsync(Rota + "sair", corpo)).StatusCode);
    Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(Rota)).StatusCode);
  }
}
