using Cash.Domain;

namespace Cash.Application;

public sealed record Recibo(Guid Id, long Versao, long Revisao);
public sealed class Conflito : Exception;
public sealed class VersaoDivergente : Exception;

public static class FalhasFinanceiras
{
  public static bool RegraViolada(Exception erro) => erro is RegraInvalida;
}

public sealed record Condicao(long Versao, string Descricao, string Categoria, Vigencia Vigencia);

public interface IConsultaFinanceira
{
  Task<Condicao?> BuscarAsync(Guid fixo, DateOnly competencia, CancellationToken ct);
}

public interface IRegistro
{
  Task<Recibo> ExecutarAsync<T>(Identidade pessoa, Guid chave, T comando,
    Func<IConsultaFinanceira, CancellationToken, Task<Lancamento>> preparar, CancellationToken ct);
}
