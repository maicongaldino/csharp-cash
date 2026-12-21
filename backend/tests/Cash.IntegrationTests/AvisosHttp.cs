using Cash.Application;
using Cash.Infrastructure;
using Cash.Infrastructure.Outbox;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using System.Net.WebSockets;
using System.Net.Http.Json;
using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Collections.Concurrent;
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
    var medidas = new ConcurrentDictionary<string, int>();
    using var observador = new MeterListener();
    observador.InstrumentPublished = (instrumento, listener) =>
    {
      if (instrumento.Meter.Name == "Cash.Outbox") listener.EnableMeasurementEvents(instrumento);
    };
    observador.SetMeasurementEventCallback<double>((instrumento, _, _, _) => medidas[instrumento.Name] = 1);
    observador.SetMeasurementEventCallback<long>((instrumento, _, _, _) => medidas[instrumento.Name] = 1);
    observador.Start();
    var destino = new Destino();
    var lote = new LoteDeAvisos(app, destino);
    while (await lote.ProcessarAsync(default) > 0) { }
    destino.Recebidos.Clear();
    var web = new Identidade(pessoa.Usuario, Guid.NewGuid());
    var referencia = SHA256.HashData(Encoding.UTF8.GetBytes(cookie));
    await banco.Database.ExecuteSqlAsync($"""
      INSERT INTO auth.sessions(id,user_id) VALUES ({web.Sessao},{web.Usuario}),({pessoa.Sessao},{pessoa.Usuario});
      INSERT INTO privado.sessoes(id,usuario,referencia,credencial)
        VALUES ({web.Sessao},{web.Usuario},{referencia},decode('01','hex'));
      """);
    var registro = new Cash.Application.Transacoes.Registrar(new RegistroLancamento(new(new(app))), TimeProvider.System);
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
    Assert.Equal(1, await new LoteDeAvisos(app, destino).ProcessarAsync(default));
    Assert.Equal(aviso, destino.Recebidos.Last());
    Assert.Equal(0, await lote.ProcessarAsync(default));
    foreach (var nome in new[] { "idade_pendente", "falhas", "retentativas", "atraso" })
      Assert.True(medidas.ContainsKey(nome), nome);

    using var rsa = RSA.Create(2048);
    var chave = new RsaSecurityKey(rsa);
    await using var baseHost = Criar(chave);
    // Encerrar o primeiro host após commit, com o despacho suspenso.
    var anterior = new Identidade(Guid.NewGuid(), Guid.NewGuid());
    await using (var parado = baseHost.WithWebHostBuilder(h =>
      h.ConfigureServices(s => s.AddSingleton(app))))
    {
      await using var escopoAnterior = parado.Services.CreateAsyncScope();
      var incluir = escopoAnterior.ServiceProvider.GetRequiredService<Cash.Application.Transacoes.Registrar>();
      await incluir.ExecutarAsync(anterior, new(Guid.NewGuid(), Guid.NewGuid(), 0,
        "despesa", "Teste", "Geral", 1, "pix"), default);
    }
    async Task<bool> PendenteAsync() => await banco.Database.SqlQuery<bool>($"""
      SELECT EXISTS (SELECT FROM financeiro.outbox WHERE usuario={anterior.Usuario}
        AND concluido IS NULL) AS "Value"
      """).SingleAsync();
    Assert.True(await PendenteAsync());
    await using var host = baseHost.WithWebHostBuilder(h =>
    {
      h.UseSetting("Auth:OrigemWeb", "https://localhost");
      h.UseSetting("Outbox:Ativa", "true");
      h.ConfigureServices(s =>
      {
        s.AddSingleton(app);
        s.AddScoped<ISessoes, Sessoes>();
      });
    });
    using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(30));
    var ct = limite.Token;
    async Task<WebSocket> ConectarAsync(bool navegador, string origem, string? token = null,
      Microsoft.AspNetCore.TestHost.TestServer? servidor = null)
    {
      var cliente = (servidor ?? host.Server).CreateWebSocketClient();
      cliente.ConfigureRequest = req =>
      {
        req.Headers.Origin = origem;
        if (navegador)
        {
          req.Headers.Cookie = "__Host-cash-session=" + cookie;
          req.Headers["X-Cash-Proxy"] = prova;
        }
        else req.Headers.Authorization = "Bearer " + (token ?? Token(chave));
      };
      return await cliente.ConnectAsync(new Uri("wss://localhost/hub/avisos"), ct);
    }

    await Assert.ThrowsAsync<InvalidOperationException>(() => ConectarAsync(true, "https://fora.invalid"));
    while (await PendenteAsync()) await Task.Delay(10, ct);
    using var navegador = await ConectarAsync(true, "https://localhost");
    using var mobile = await ConectarAsync(false, "https://localhost");
    async Task IniciarAsync(WebSocket socket)
    {
      await socket.SendAsync("{\"protocol\":\"json\",\"version\":1}\u001e"u8.ToArray(), WebSocketMessageType.Text, true, ct);
      Assert.Equal("{}", await LerAsync(socket, ct));
    }
    await IniciarAsync(navegador);
    await IniciarAsync(mobile);
    await using var escopo = host.Services.CreateAsyncScope();
    var enviar = escopo.ServiceProvider.GetRequiredService<INotificador>();
    var conexoes = host.Services.GetRequiredService<Cash.Api.TempoReal.ConexoesAtivas>();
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
    using var http = host.CreateClient();
    http.DefaultRequestHeaders.Authorization = new("Bearer", Token(chave));
    const string rota = "/api/v1/transacoes";
    var inicial = await http.GetAsync(rota, ct);
    http.DefaultRequestHeaders.IfNoneMatch.Add(inicial.Headers.ETag!);
    await sessoes.RevogarAsync(web, false, ct);
    var nova = new Cash.Application.Transacoes.NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0,
      "receita", "Teste", "Geral", 50, "dinheiro");
    (await http.PostAsJsonAsync(rota, nova, ct)).EnsureSuccessStatusCode();
    Assert.Contains("\"revisao\":2", await LerAsync(mobile, ct));
    await EncerradaAsync(navegador, ct);
    mobile.Abort();
    while (conexoes.Quantidade != 0) await Task.Delay(10, ct);
    (await http.PostAsJsonAsync(rota, nova with { Chave = Guid.NewGuid(), Id = Guid.NewGuid() }, ct))
      .EnsureSuccessStatusCode();
    while (await banco.Database.SqlQuery<bool>($"""
      SELECT EXISTS (SELECT FROM financeiro.outbox WHERE usuario={pessoa.Usuario}
        AND concluido IS NULL) AS "Value"
      """).SingleAsync(ct)) await Task.Delay(10, ct);
    using var retomada = await ConectarAsync(false, "https://localhost");
    await IniciarAsync(retomada);
    while (conexoes.Quantidade != 1) await Task.Delay(10, ct);
    var recuperado = await http.GetFromJsonAsync<Historico>(rota, ct);
    Assert.Equal(3, recuperado!.Revisao);
    Assert.Equal(3, recuperado.Quantidade);
    foreach (var revisao in new long[] { 3, 3, 2 })
    {
      await enviar.EnviarAsync(pessoa.Usuario, aviso with { Revisao = revisao }, ct);
      Assert.Contains($"\"revisao\":{revisao}", await LerAsync(retomada, ct));
    }
    Assert.Equal(3, (await http.GetFromJsonAsync<Historico>(rota, ct))!.Quantidade);
    var outra = new EntradaTests { pessoa = new(pessoa.Usuario, Guid.NewGuid()) };
    await banco.Database.ExecuteSqlAsync($"""
      INSERT INTO auth.sessions(id,user_id) VALUES ({outra.pessoa.Sessao},{pessoa.Usuario})
      """, ct);
    using var paralela = await ConectarAsync(false, "https://localhost", outra.Token(chave));
    await IniciarAsync(paralela);
    while (conexoes.Quantidade != 2) await Task.Delay(10, ct);
    await banco.Database.ExecuteSqlAsync($"DELETE FROM auth.sessions WHERE id={pessoa.Sessao}", ct);
    var tempo = Stopwatch.StartNew();
    await enviar.EnviarAsync(pessoa.Usuario, aviso with { Revisao = 3 }, ct);
    await EncerradaAsync(retomada, ct);
    Assert.True(tempo.Elapsed < TimeSpan.FromSeconds(2));
    Assert.Contains("\"revisao\":3", await LerAsync(paralela, ct));
    await using var substituta = baseHost.WithWebHostBuilder(h =>
    {
      h.UseSetting("Auth:OrigemWeb", "https://localhost");
      h.ConfigureServices(s =>
      {
        s.AddSingleton(app);
        s.AddScoped<ISessoes, Sessoes>();
      });
    });
    using var migrada = await ConectarAsync(false, "https://localhost", outra.Token(chave), substituta.Server);
    await IniciarAsync(migrada);
    var novas = substituta.Services.GetRequiredService<Cash.Api.TempoReal.ConexoesAtivas>();
    while (novas.Quantidade != 1) await Task.Delay(10, ct);
    await using var segundo = substituta.Services.CreateAsyncScope();
    var outroEnvio = segundo.ServiceProvider.GetRequiredService<INotificador>();
    await outroEnvio.EnviarAsync(pessoa.Usuario, aviso, ct);
    Assert.Contains("\"revisao\":1", await LerAsync(migrada, ct));
    await sessoes.RevogarAsync(outra.pessoa, true, ct);
    tempo.Restart();
    await Task.WhenAll(enviar.EnviarAsync(pessoa.Usuario, aviso, ct),
      outroEnvio.EnviarAsync(pessoa.Usuario, aviso, ct));
    await EncerradaAsync(paralela, ct);
    await EncerradaAsync(migrada, ct);
    Assert.True(tempo.Elapsed < TimeSpan.FromSeconds(2));
    var temporaria = new EntradaTests();
    await banco.Database.ExecuteSqlAsync($"""
      INSERT INTO auth.sessions(id,user_id) VALUES ({temporaria.pessoa.Sessao},{temporaria.pessoa.Usuario})
      """, ct);
    using var curta = await ConectarAsync(false, "https://localhost", temporaria.Token(chave), substituta.Server);
    await IniciarAsync(curta);
    while (novas.Quantidade != 1) await Task.Delay(10, ct);
    await banco.Database.ExecuteSqlAsync($"""
      UPDATE privado.sessoes SET expira=now() WHERE id={temporaria.pessoa.Sessao}
      """, ct);
    await outroEnvio.EnviarAsync(temporaria.pessoa.Usuario, aviso, ct);
    await EncerradaAsync(curta, ct);
    while (novas.Quantidade != 0) await Task.Delay(10, ct);
    var jwt = new EntradaTests();
    await banco.Database.ExecuteSqlAsync($"""
      INSERT INTO auth.sessions(id,user_id) VALUES ({jwt.pessoa.Sessao},{jwt.pessoa.Usuario})
      """, ct);
    using var expira = await ConectarAsync(false, "https://localhost",
      jwt.Token(chave, minutos: 1, diferencaSegundos: -57), substituta.Server);
    await IniciarAsync(expira);
    while (novas.Quantidade != 1) await Task.Delay(10, ct);
    await Task.Delay(TimeSpan.FromSeconds(3.1), ct);
    await outroEnvio.EnviarAsync(jwt.pessoa.Usuario, aviso, ct);
    await EncerradaAsync(expira, ct);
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
