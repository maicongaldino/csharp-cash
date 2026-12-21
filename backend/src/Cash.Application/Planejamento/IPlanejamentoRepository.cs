using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.Operacoes;
using Cash.Application.Planejamento.UseCases.Salvar;

namespace Cash.Application.Planejamento;

/// <summary>
/// Persiste o planejamento financeiro único da conta com valores em centavos.
/// </summary>
public interface IPlanejamentoRepository
{
    /// <summary>Grava a criação ou atualização do planejamento da conta.</summary>
    Task<Recibo> SalvarAsync(Identidade pessoa, Plano dados, CancellationToken cancellationToken);
}
