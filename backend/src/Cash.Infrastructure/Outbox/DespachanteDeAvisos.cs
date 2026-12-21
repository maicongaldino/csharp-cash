using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Npgsql;

namespace Cash.Infrastructure.Outbox;

/// <summary>
/// Serviço em segundo plano que processa lotes da outbox em escopos isolados e busca pendências periodicamente
/// mesmo quando o sinal em memória de um commit se perde ou ocorre reinício da instância.
/// </summary>
public sealed class DespachanteDeAvisos(IServiceScopeFactory escopos, SinalDeDespacho sinal) : BackgroundService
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
                var lote = escopo.ServiceProvider.GetRequiredService<LoteDeAvisos>();

                if (await lote.ProcessarAsync(stoppingToken) == TamanhoMaximoDoLote)
                {
                    continue;
                }
            }
            catch (NpgsqlException)
            {
                LoteDeAvisos.Falhas.Add(1);
            }

            await sinal.EsperarAsync(stoppingToken);
        }
    }
}
