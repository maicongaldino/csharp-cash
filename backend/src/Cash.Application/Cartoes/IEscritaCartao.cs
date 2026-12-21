namespace Cash.Application.Cartoes;

/// <summary>Persiste o cartão e seu limite, preservando vínculos ao arquivar.</summary>
public interface IEscritaCartao
{
  Task<Recibo> SalvarAsync(Identidade pessoa, DadosCartao dados, CancellationToken ct);
}
