namespace Cash.Application;

public sealed record Movimento(Guid Id, long Versao, string Tipo, string Descricao, string Categoria,
  long Centavos, DateOnly Data, string Meio, Guid? Cartao, Guid? Fixo, DateOnly? Competencia);

public sealed record Historico(Guid Geracao, long Revisao, long ReceitasCentavos, long DespesasCentavos,
  long Quantidade, IReadOnlyList<Movimento> Itens);

public interface ILeitura
{
  Task<Recibo?> ReciboAsync(Identidade pessoa, Guid chave, CancellationToken ct);
  Task<Historico?> HistoricoAsync(Identidade pessoa, int pagina, int tamanho,
    Func<Guid, long, bool> atualizado, CancellationToken ct);
}
