using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Npgsql;

namespace Cash.Infrastructure.Outbox;

/// <summary>Abre um escopo por lote e busca pendências mesmo quando o sinal de commit se perde.</summary>
public sealed class DespachanteDeAvisos(IServiceScopeFactory escopos, SinalDeDespacho sinal) : BackgroundService
{
  protected override async Task ExecuteAsync(CancellationToken stoppingToken)
  {
    while (!stoppingToken.IsCancellationRequested)
    {
      try
      {
        await using var escopo = escopos.CreateAsyncScope();
        var lote = escopo.ServiceProvider.GetRequiredService<LoteDeAvisos>();
        if (await lote.ProcessarAsync(stoppingToken) == 10) continue;
      }
      catch (NpgsqlException) { LoteDeAvisos.Falhas.Add(1); }
      await sinal.EsperarAsync(stoppingToken);
    }
  }
}
