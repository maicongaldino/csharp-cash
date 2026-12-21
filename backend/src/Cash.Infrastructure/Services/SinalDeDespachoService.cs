using System.Threading.Channels;

namespace Cash.Infrastructure.Services;

/// <summary>
/// Agrupa notificações de commit em um canal limitado de capacidade 1 para acordar o worker sem acumular chamadas.
/// </summary>
public sealed class SinalDeDespachoService
{
    private static readonly TimeSpan IntervaloDeSondagem = TimeSpan.FromSeconds(5);
    private readonly Channel<bool> _fila = Channel.CreateBounded<bool>(1);

    /// <summary>Sinaliza que há novos eventos na outbox prontos para despacho imediato.</summary>
    public void Acordar() => _fila.Writer.TryWrite(true);

    /// <summary>Aguarda um novo sinal de commit ou o intervalo periódico de sondagem de segurança.</summary>
    /// <param name="cancellationToken">Token de cancelamento do worker hospedado.</param>
    public async Task EsperarAsync(CancellationToken cancellationToken)
    {
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limite.CancelAfter(IntervaloDeSondagem);

        try
        {
            await _fila.Reader.ReadAsync(limite.Token);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            // Tempo de sondagem atingido normalmente; o laço voltará a verificar a outbox.
        }
    }
}
