using System.Diagnostics.Metrics;
using Cash.Application.Contratos.TempoReal;
using Npgsql;

namespace Cash.Infrastructure.Services;

/// <summary>
/// Serviço que reserva eventos pendentes na outbox do PostgreSQL e executa o envio fora da transação de reserva,
/// contabilizando métricas de atraso, falhas, retentativas e idade pendente.
/// </summary>
public sealed class OutboxAvisosService(NpgsqlDataSource fonte, INotificacaoTempoRealService notificacaoService)
{
    private const string SqlIdadePendente = "SELECT financeiro.idade_pendente()";

    private const string SqlReservarEventos = """
        SELECT usuario, nome, versao, id, geracao, revisao, reserva, criado, tentativas
        FROM financeiro.reservar()
        """;

    private const string SqlFinalizarEvento = "SELECT financeiro.finalizar($1, $2, $3)";

    private static readonly TimeSpan LimiteEnvioPorAviso = TimeSpan.FromSeconds(2);
    private static readonly Meter Metricas = new("Cash.Outbox");
    internal static readonly Counter<long> Falhas = Metricas.CreateCounter<long>("falhas");
    private static readonly Counter<long> Retentativas = Metricas.CreateCounter<long>("retentativas");
    private static readonly Histogram<double> Atraso = Metricas.CreateHistogram<double>("atraso", "s");
    private static readonly Gauge<double> Idade = Metricas.CreateGauge<double>("idade_pendente", "s");

    private sealed record EventoPendente(
        Guid Usuario,
        Aviso Aviso,
        Guid Reserva,
        DateTime CriadoEmUtc,
        int Tentativas);

    /// <summary>
    /// Reserva e despacha o próximo lote de avisos pendentes da outbox.
    /// </summary>
    /// <param name="cancellationToken">Token de cancelamento do processamento.</param>
    /// <returns>Quantidade de eventos reservados e processados no lote.</returns>
    public async Task<int> ProcessarAsync(CancellationToken cancellationToken)
    {
        await RegistrarIdadePendenteAsync(cancellationToken);

        var pendentes = await ReservarEventosAsync(cancellationToken);
        foreach (var item in pendentes)
        {
            await ProcessarItemAsync(item, cancellationToken);
        }

        return pendentes.Count;
    }

    private async Task RegistrarIdadePendenteAsync(CancellationToken cancellationToken)
    {
        await using var comando = fonte.CreateCommand(SqlIdadePendente);
        var idadeSegundos = (double)(await comando.ExecuteScalarAsync(cancellationToken))!;
        Idade.Record(idadeSegundos);
    }

    private async Task<List<EventoPendente>> ReservarEventosAsync(CancellationToken cancellationToken)
    {
        var itens = new List<EventoPendente>();

        await using var comando = fonte.CreateCommand(SqlReservarEventos);
        await using var leitor = await comando.ExecuteReaderAsync(cancellationToken);

        while (await leitor.ReadAsync(cancellationToken))
        {
            var aviso = new Aviso(
                leitor.GetString(1),
                leitor.GetInt32(2),
                leitor.GetGuid(3),
                leitor.GetGuid(4),
                leitor.GetInt64(5));

            itens.Add(new EventoPendente(
                leitor.GetGuid(0),
                aviso,
                leitor.GetGuid(6),
                leitor.GetDateTime(7),
                leitor.GetInt32(8)));
        }

        return itens;
    }

    private async Task ProcessarItemAsync(EventoPendente item, CancellationToken cancellationToken)
    {
        if (item.Tentativas > 1)
        {
            Retentativas.Add(1);
        }

        var entregue = await TentarEnviarAsync(item, cancellationToken);
        await FinalizarEventoAsync(item.Aviso.Id, item.Reserva, entregue, cancellationToken);
    }

    private async Task<bool> TentarEnviarAsync(EventoPendente item, CancellationToken cancellationToken)
    {
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limite.CancelAfter(LimiteEnvioPorAviso);

        try
        {
            await notificacaoService.EnviarAsync(item.Usuario, item.Aviso, limite.Token);
            Atraso.Record((DateTime.UtcNow - item.CriadoEmUtc).TotalSeconds);
            return true;
        }
        catch (Exception) when (!cancellationToken.IsCancellationRequested)
        {
            Falhas.Add(1);
            return false;
        }
    }

    private async Task FinalizarEventoAsync(
        Guid eventoId,
        Guid reserva,
        bool sucesso,
        CancellationToken cancellationToken)
    {
        await using var comando = fonte.CreateCommand(SqlFinalizarEvento);
        comando.Parameters.AddWithValue(eventoId);
        comando.Parameters.AddWithValue(reserva);
        comando.Parameters.AddWithValue(sucesso);
        await comando.ExecuteNonQueryAsync(cancellationToken);
    }
}
