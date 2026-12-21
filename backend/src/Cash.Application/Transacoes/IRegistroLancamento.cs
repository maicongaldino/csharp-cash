using Cash.Domain;

namespace Cash.Application;

/// <summary>Coordena a preparação e a gravação de um lançamento no contexto da conta.</summary>
public interface IRegistroLancamento
{
  Task<Recibo> ExecutarAsync<T>(Identidade pessoa, Guid chave, T comando,
    Func<IConsultaVigencia, CancellationToken, Task<Lancamento>> preparar, CancellationToken ct);
}
