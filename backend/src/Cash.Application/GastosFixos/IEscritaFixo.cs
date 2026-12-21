namespace Cash.Application.GastosFixos;

/// <summary>Persiste a recorrência e as condições da competência na mesma operação.</summary>
public interface IEscritaFixo
{
  Task<Recibo> SalvarAsync(Identidade pessoa, DadosFixo dados, CancellationToken ct);
}
