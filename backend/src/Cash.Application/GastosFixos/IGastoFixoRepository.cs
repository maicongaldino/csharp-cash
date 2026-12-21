using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.Operacoes;
using Cash.Application.GastosFixos.UseCases.Salvar;

namespace Cash.Application.GastosFixos;

/// <summary>
/// Persiste a recorrência e as condições vigentes da competência na mesma transação.
/// </summary>
public interface IGastoFixoRepository
{
    /// <summary>Grava a recorrência e a respectiva condição de vigência.</summary>
    Task<Recibo> SalvarAsync(Identidade pessoa, DadosFixo dados, CancellationToken cancellationToken);
}
