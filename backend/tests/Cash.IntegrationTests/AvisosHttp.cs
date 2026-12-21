using Cash.Application;
using Cash.Infrastructure;
using Cash.Infrastructure.Outbox;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using Xunit;

public partial class EntradaTests
{
  private sealed class Destino : INotificador
  {
    public List<Aviso> Recebidos { get; } = [];
    public bool Falhar { get; set; }
    public Task EnviarAsync(Guid usuario, Aviso aviso, CancellationToken ct)
    {
      Recebidos.Add(aviso);
      if (Falhar) throw new InvalidOperationException("falha simulada");
      return Task.CompletedTask;
    }
  }

  internal async Task VerificarAvisosAsync(NpgsqlDataSource app, Banco banco)
  {
    var destino = new Destino();
    var lote = new Lote(app, destino);
    while (await lote.ProcessarAsync(default) > 0) { }
    destino.Recebidos.Clear();
    var web = new Identidade(pessoa.Usuario, Guid.NewGuid());
    var referencia = SHA256.HashData(Encoding.UTF8.GetBytes(cookie));
    await banco.Database.ExecuteSqlAsync($"""
      INSERT INTO auth.sessions(id,user_id) VALUES ({web.Sessao},{web.Usuario}),({pessoa.Sessao},{pessoa.Usuario});
      INSERT INTO privado.sessoes(id,usuario,referencia,credencial)
        VALUES ({web.Sessao},{web.Usuario},{referencia},decode('01','hex'));
      """);
    var registro = new Cash.Application.Transacoes.Registrar(new RegistroFinanceiro(new(app)), TimeProvider.System);
    await registro.ExecutarAsync(pessoa, new(Guid.NewGuid(), Guid.NewGuid(), 0,
      "despesa", "Teste", "Geral", 1, "pix"), default);
    destino.Falhar = true;
    Assert.Equal(1, await lote.ProcessarAsync(default));
    var aviso = Assert.Single(destino.Recebidos);
    destino.Falhar = false;
    await banco.Database.ExecuteSqlAsync($"UPDATE financeiro.outbox SET proxima=now() WHERE id={aviso.Id}");
    await using (var reservar = app.CreateCommand("SELECT id FROM financeiro.reservar()"))
      Assert.Equal(aviso.Id, await reservar.ExecuteScalarAsync());
    Assert.Equal(0, await lote.ProcessarAsync(default));
    await banco.Database.ExecuteSqlAsync($"UPDATE financeiro.outbox SET proxima=now() WHERE id={aviso.Id}");
    Assert.Equal(1, await new Lote(app, destino).ProcessarAsync(default));
    Assert.Equal(aviso, destino.Recebidos.Last());
    Assert.Equal(0, await lote.ProcessarAsync(default));

    using var rsa = RSA.Create(2048);
    var chave = new RsaSecurityKey(rsa);
    await using var baseHost = Criar(chave);
    await using var host = baseHost.WithWebHostBuilder(h =>
    {
      h.UseSetting("Auth:OrigemWeb", "https://localhost");
      h.ConfigureServices(s =>
      {
        s.AddSingleton(app);
        s.AddScoped<ISessoes, Sessoes>();
      });
    });
    using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(12));
    var ct = limite.Token;
    async Task<WebSocket> ConectarAsync(bool navegador, string origem)
    {
      var cliente = host.Server.CreateWebSocketClient();
      cliente.ConfigureRequest = req =>
      {
        req.Headers.Origin = origem;
        if (navegador)
        {
          req.Headers.Cookie = "__Host-cash-session=" + cookie;
          req.Headers["X-Cash-Proxy"] = prova;
        }
        else req.Headers.Authorization = "Bearer " + Token(chave);
      };
      return await cliente.ConnectAsync(new Uri("wss://localhost/hub/avisos"), ct);
    }

    await Assert.ThrowsAsync<InvalidOperationException>(() => ConectarAsync(true, "https://fora.invalid"));
    using var navegador = await ConectarAsync(true, "https://localhost");
    using var mobile = await ConectarAsync(false, "https://localhost");
    foreach (var socket in new[] { navegador, mobile })
    {
      await socket.SendAsync("{\"protocol\":\"json\",\"version\":1}\u001e"u8.ToArray(), WebSocketMessageType.Text, true, ct);
      Assert.Equal("{}", await LerAsync(socket, ct));
    }
    await using var escopo = host.Services.CreateAsyncScope();
    var enviar = escopo.ServiceProvider.GetRequiredService<INotificador>();
    var conexoes = host.Services.GetRequiredService<Cash.Api.TempoReal.Conexoes>();
    while (conexoes.Quantidade != 2) await Task.Delay(10, ct);
    await enviar.EnviarAsync(Guid.NewGuid(), aviso with { Revisao = 99 }, ct);
    await enviar.EnviarAsync(pessoa.Usuario, aviso, ct);
    foreach (var socket in new[] { navegador, mobile })
    {
      var mensagem = JsonNode.Parse(await LerAsync(socket, ct))!;
      Assert.Equal("ContaAlterada", mensagem["target"]!.GetValue<string>());
      var dados = mensagem["arguments"]![0]!.AsObject();
      Assert.Equal(5, dados.Count);
      Assert.Equal(1, dados["revisao"]!.GetValue<long>());
    }
    var sessoes = new Sessoes(app);
    await sessoes.RevogarAsync(web, false, ct);
    await enviar.EnviarAsync(pessoa.Usuario, aviso with { Revisao = 2 }, ct);
    Assert.Contains("\"revisao\":2", await LerAsync(mobile, ct));
    await EncerradaAsync(navegador, ct);
    await banco.Database.ExecuteSqlAsync($"DELETE FROM auth.sessions WHERE id={pessoa.Sessao}", ct);
    await enviar.EnviarAsync(pessoa.Usuario, aviso with { Revisao = 3 }, ct);
    await EncerradaAsync(mobile, ct);
  }

  private static async Task<string> LerAsync(WebSocket socket, CancellationToken ct)
  {
    var bytes = new byte[4096];
    var resultado = await socket.ReceiveAsync(bytes, ct);
    Assert.True(resultado.EndOfMessage);
    return Encoding.UTF8.GetString(bytes, 0, resultado.Count).TrimEnd('\u001e');
  }

  private static async Task EncerradaAsync(WebSocket socket, CancellationToken ct)
  {
    try
    {
      var texto = await LerAsync(socket, ct);
      Assert.True(texto == "" || JsonNode.Parse(texto)!["type"]!.GetValue<int>() == 7);
    }
    catch (WebSocketException) { }
  }
}
