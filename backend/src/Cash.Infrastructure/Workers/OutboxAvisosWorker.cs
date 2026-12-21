using Cash.Infrastructure.Services;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Npgsql;

namespace Cash.Infrastructure.Workers;

/// <summary>
/// Worker em segundo plano que processa lotes da outbox em escopos isolados e busca pendências periodicamente
/// mesmo quando o sinal em memória de um commit se perde ou ocorre reinício da instância.
/// </summary>
public sealed class OutboxAvisosWorker(IServiceScopeFactory escopos, SinalDeDespachoService sinal) : BackgroundService
{
    private const int TamanhoMaximoDoLote = 10;

    /// <inheritdoc/>
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var escopo = escopos.CreateAsyncScope();
                var outboxService = escopo.ServiceProvider.GetRequiredService<OutboxAvisosService>();

                if (await outboxService.ProcessarAsync(stoppingToken) == TamanhoMaximoDoLote)
                {
                    continue;
                }
            }
            catch (NpgsqlException)
            {
                OutboxAvisosService.Falhas.Add(1);
            }

            await sinal.EsperarAsync(stoppingToken);
        }
    }
}
