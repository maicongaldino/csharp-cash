namespace Cash.Infrastructure.Outbox;

/// <summary>Agrupa notificações de commit para acordar o despachante sem acumular chamadas.</summary>
public sealed class SinalDeDespacho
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
