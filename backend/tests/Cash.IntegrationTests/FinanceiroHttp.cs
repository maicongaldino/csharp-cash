using Cash.Application;
using Cash.Application.Transacoes;
using Cash.Application.GastosFixos;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using Xunit;

public partial class EntradaTests
{
  internal async Task VerificarFinanceiroAsync(NpgsqlDataSource app)
  {
    using var rsa = RSA.Create(2048);
    var chave = new RsaSecurityKey(rsa);
    await using var baseHost = Criar(chave);
    await using var host = baseHost.WithWebHostBuilder(h =>
      h.ConfigureServices(s => s.AddSingleton(app)));
    using var cliente = host.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions
    {
      BaseAddress = new Uri("https://localhost")
    });
    const string rota = "/api/v1/transacoes";
    const string pagina = rota + "?tamanho=1";
    var exemplo = ContratoV1.Ler("api-v1.json");
    var entrada = exemplo["comando"]!.Deserialize<NovaTransacao>(JsonSerializerOptions.Web)!;
    Assert.Equal(HttpStatusCode.Unauthorized, (await cliente.GetAsync(rota)).StatusCode);
    cliente.DefaultRequestHeaders.Authorization = new("Bearer", Token(chave));
    var contrato = await cliente.GetStringAsync("/openapi/v1.json");
    Assert.True(ContratoV1.Compativel(ContratoV1.Ler("openapi-v1.json"), JsonNode.Parse(contrato)));
    var anterior = await cliente.PostAsJsonAsync(rota, exemplo["comando"]);
    Assert.Equal(exemplo["recibo"]!.Deserialize<Recibo>(JsonSerializerOptions.Web),
      await anterior.Content.ReadFromJsonAsync<Recibo>());
    foreach (var (dados, status) in new[] {
      (entrada with { Chave = Guid.NewGuid(), Centavos = 0 }, 422),
      (entrada with { Chave = Guid.NewGuid(), VersaoEsperada = 1 }, 412),
      (entrada, 200), (entrada, 200), (entrada with { Centavos = 1 }, 409) })
    {
      var resposta = await cliente.PostAsJsonAsync(rota, dados);
      Assert.Equal(status, (int)resposta.StatusCode);
      if (status != 200) Assert.Equal("application/problem+json", resposta.Content.Headers.ContentType?.MediaType);
      if (status == 409)
        Assert.True(ContratoV1.Compativel(exemplo["erro"], await resposta.Content.ReadFromJsonAsync<JsonNode>()));
    }
    Assert.Equal(new Recibo(entrada.Id, 1, 1),
      await cliente.GetFromJsonAsync<Recibo>("/api/v1/recibos/" + entrada.Chave));
    var primeira = await cliente.GetAsync(pagina);
    cliente.DefaultRequestHeaders.IfNoneMatch.Add(primeira.Headers.ETag!);
    Assert.Equal(HttpStatusCode.NotModified, (await cliente.GetAsync(pagina)).StatusCode);
    var nova = entrada with { Tipo = "despesa", Id = Guid.NewGuid(), Chave = Guid.NewGuid(), Centavos = 13 };
    (await cliente.PostAsJsonAsync(rota, nova)).EnsureSuccessStatusCode();
    var historico = await cliente.GetFromJsonAsync<Historico>(pagina);
    Assert.NotNull(historico);
    Assert.Equal(2, historico.Revisao);
    Assert.Equal(2, historico.Quantidade);
    Assert.Equal(42, historico.ReceitasCentavos);
    Assert.Equal(13, historico.DespesasCentavos);
    var outra = await cliente.GetFromJsonAsync<Historico>(pagina + "&pagina=2");
    Assert.NotEqual(Assert.Single(historico.Itens).Id, Assert.Single(outra!.Itens).Id);
    var pagamento = new Pagamento(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), 1,
      new DateOnly(2026, 1, 1), "pix");
    Assert.Equal(422, (int)(await cliente.PostAsJsonAsync("/api/v1/gastos-fixos/pagamentos", pagamento)).StatusCode);
    cliente.DefaultRequestHeaders.Authorization = null;
    cliente.DefaultRequestHeaders.Add("Cookie", "__Host-cash-session=" + cookie);
    cliente.DefaultRequestHeaders.Add("X-Cash-Proxy", prova);
    Assert.Equal(HttpStatusCode.Forbidden, (await cliente.PostAsJsonAsync(rota, entrada)).StatusCode);
  }
}
