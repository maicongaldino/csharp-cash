using Cash.Application;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using Xunit;

internal static class LoginWeb
{
  private sealed class Provedor(Identidade id) : IProvedorIdentidade
  {
    public Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken ct) =>
      Task.FromResult<Credencial?>(new(id, "segredo-sintetico"));
    public Task<Credencial?> RenovarAsync(string token, CancellationToken ct) =>
      Task.FromResult<Credencial?>(new(id, "rotacao-sintetica"));
  }

  public static async Task VerificarAsync(NpgsqlDataSource admin, NpgsqlDataSource app)
  {
    var id = new Identidade(Guid.NewGuid(), Guid.NewGuid());
    await using var inserir = admin.CreateCommand("INSERT INTO auth.sessions(id,user_id) VALUES ($1,$2)");
    inserir.Parameters.AddWithValue(id.Sessao);
    inserir.Parameters.AddWithValue(id.Usuario);
    await inserir.ExecuteNonQueryAsync();
    var prova = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
    await using var host = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
    {
      builder.UseEnvironment("Testing");
      builder.UseSetting("Auth:Proxy", prova);
      builder.ConfigureServices(s =>
      {
        s.AddDataProtection().UseEphemeralDataProtectionProvider();
        s.AddSingleton(app);
        s.AddSingleton<IProvedorIdentidade>(new Provedor(id));
      });
    });
    using var cliente = host.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
    cliente.DefaultRequestHeaders.Add("X-Cash-Proxy", prova);
    async Task AtualizarToken()
    {
      var resposta = await cliente.GetAsync("/auth/csrf");
      Assert.Equal(HttpStatusCode.NoContent, resposta.StatusCode);
      var token = resposta.Headers.GetValues("Set-Cookie").Single(v => v.StartsWith("XSRF-TOKEN=")).Split(';')[0].Split('=')[1];
      cliente.DefaultRequestHeaders.Remove("X-XSRF-TOKEN");
      cliente.DefaultRequestHeaders.Add("X-XSRF-TOKEN", token);
    }
    var credenciais = new { email = "teste@example.invalid", senha = "teste" };
    Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsJsonAsync("/auth/entrar", credenciais)).StatusCode);
    await AtualizarToken();
    var login = await cliente.PostAsJsonAsync("/auth/entrar", credenciais);
    Assert.Equal(HttpStatusCode.NoContent, login.StatusCode);
    var cookie = login.Headers.GetValues("Set-Cookie").Single(v => v.StartsWith("__Host-cash-session="));
    foreach (var parte in new[] { "secure", "httponly", "samesite=lax", "path=/" }) Assert.Contains(parte, cookie.ToLowerInvariant());
    Assert.DoesNotContain("domain=", cookie.ToLowerInvariant());
    Assert.DoesNotContain("sintetico", cookie);
    Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsync("/auth/renovar", null)).StatusCode);
    await AtualizarToken();
    Assert.Equal(HttpStatusCode.NoContent, (await cliente.PostAsync("/auth/renovar", null)).StatusCode);
    Assert.Equal(HttpStatusCode.OK, (await cliente.GetAsync("/api/sessao/")).StatusCode);
    Assert.Equal(HttpStatusCode.NoContent, (await cliente.PostAsJsonAsync("/api/sessao/sair", new { todas = false })).StatusCode);
    Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync("/api/sessao/")).StatusCode);
  }
}
