using Cash.Application;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Npgsql;
using System.Diagnostics.Metrics;

namespace Cash.Infrastructure.Outbox;

public sealed class Sinal
{
  private readonly System.Threading.Channels.Channel<bool> fila =
    System.Threading.Channels.Channel.CreateBounded<bool>(1);
  public void Acordar() => fila.Writer.TryWrite(true);
  public async Task EsperarAsync(CancellationToken ct)
  {
    using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
    limite.CancelAfter(TimeSpan.FromSeconds(5));
    try { await fila.Reader.ReadAsync(limite.Token); }
    catch (OperationCanceledException) when (!ct.IsCancellationRequested) { }
  }
}

public sealed class Despachante(IServiceScopeFactory escopos, Sinal sinal) : BackgroundService
{
  protected override async Task ExecuteAsync(CancellationToken stoppingToken)
  {
    while (!stoppingToken.IsCancellationRequested)
    {
      try
      {
        await using var escopo = escopos.CreateAsyncScope();
        var lote = escopo.ServiceProvider.GetRequiredService<Lote>();
        if (await lote.ProcessarAsync(stoppingToken) == 10) continue;
      }
      catch (NpgsqlException) { Lote.Falhas.Add(1); }
      await sinal.EsperarAsync(stoppingToken);
    }
  }
}

public sealed class Lote(NpgsqlDataSource fonte, INotificador destino)
{
  private static readonly Meter Metricas = new("Cash.Outbox");
  internal static readonly Counter<long> Falhas = Metricas.CreateCounter<long>("falhas");
  private static readonly Counter<long> Retentativas = Metricas.CreateCounter<long>("retentativas");
  private static readonly Histogram<double> Atraso = Metricas.CreateHistogram<double>("atraso", "s");
  private static readonly Gauge<double> Idade = Metricas.CreateGauge<double>("idade_pendente", "s");

  private sealed record Pendente(Guid Usuario, Aviso Aviso, Guid Reserva, DateTime Criado, int Tentativas);

  public async Task<int> ProcessarAsync(CancellationToken ct)
  {
    var itens = new List<Pendente>();
    await using (var idade = fonte.CreateCommand("SELECT financeiro.idade_pendente()"))
      Idade.Record((double)(await idade.ExecuteScalarAsync(ct))!);
    await using (var cmd = fonte.CreateCommand("""
      SELECT usuario,nome,versao,id,geracao,revisao,reserva,criado,tentativas FROM financeiro.reservar()
      """))
    await using (var dados = await cmd.ExecuteReaderAsync(ct))
      while (await dados.ReadAsync(ct))
        itens.Add(new(dados.GetGuid(0), new(dados.GetString(1), dados.GetInt32(2), dados.GetGuid(3),
          dados.GetGuid(4), dados.GetInt64(5)), dados.GetGuid(6), dados.GetDateTime(7), dados.GetInt32(8)));

    foreach (var item in itens)
    {
      if (item.Tentativas > 1) Retentativas.Add(1);
      var sucesso = false;
      using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
      limite.CancelAfter(TimeSpan.FromSeconds(2));
      try
      {
        await destino.EnviarAsync(item.Usuario, item.Aviso, limite.Token);
        sucesso = true;
        Atraso.Record((DateTime.UtcNow - item.Criado).TotalSeconds);
      }
      catch (Exception) when (!ct.IsCancellationRequested) { Falhas.Add(1); }
      await using var concluir = fonte.CreateCommand("SELECT financeiro.finalizar($1,$2,$3)");
      concluir.Parameters.AddWithValue(item.Aviso.Id);
      concluir.Parameters.AddWithValue(item.Reserva);
      concluir.Parameters.AddWithValue(sucesso);
      await concluir.ExecuteNonQueryAsync(ct);
    }
    return itens.Count;
  }
}
