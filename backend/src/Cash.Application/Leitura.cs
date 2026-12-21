namespace Cash.Application;

public sealed record Movimento(Guid Id, long Versao, string Tipo, string Descricao, string Categoria,
  long Centavos, DateOnly Data, string Meio, Guid? Cartao, Guid? Fixo, DateOnly? Competencia);

public sealed record Historico(Guid Geracao, long Revisao, long ReceitasCentavos, long DespesasCentavos,
  long Quantidade, IReadOnlyList<Movimento> Itens);

public sealed record CartaoConta(Guid Id, long Versao, string Nome, bool Arquivado, long? LimiteCentavos);
public sealed record FixoConta(Guid Id, long Versao, string Descricao, string Categoria, int Dia,
  long Centavos, DateOnly Inicio, DateOnly? Fim);
public sealed record PlanoConta(Guid Id, long Versao, long RendaCentavos, long GuardadoCentavos,
  long ObjetivoCentavos, decimal Percentual, string NomeObjetivo);
public sealed record CadastrosConta(Guid Geracao, long Revisao, PlanoConta? Planejamento,
  IReadOnlyList<CartaoConta> Cartoes, IReadOnlyList<FixoConta> Condicoes);

public interface ILeitura
{
  Task<CadastrosConta?> CadastrosAsync(Identidade pessoa, Func<Guid, long, bool> atualizado, CancellationToken ct);
  Task<Recibo?> ReciboAsync(Identidade pessoa, Guid chave, CancellationToken ct);
  Task<Historico?> HistoricoAsync(Identidade pessoa, int pagina, int tamanho,
    Func<Guid, long, bool> atualizado, CancellationToken ct);
}
