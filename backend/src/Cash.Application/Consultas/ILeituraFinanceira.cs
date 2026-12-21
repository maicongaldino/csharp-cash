namespace Cash.Application;

/// <summary>Consulta os dados da conta e permite dispensar a leitura quando a revisão já está no cliente.</summary>
public interface ILeituraFinanceira
{
  Task<CadastrosConta?> CadastrosAsync(Identidade pessoa, Func<Guid, long, bool> atualizado, CancellationToken ct);
  Task<Recibo?> ReciboAsync(Identidade pessoa, Guid chave, CancellationToken ct);
  Task<Historico?> HistoricoAsync(Identidade pessoa, int pagina, int tamanho,
    Func<Guid, long, bool> atualizado, CancellationToken ct);
}
