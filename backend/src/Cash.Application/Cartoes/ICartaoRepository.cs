using Cash.Application.Cartoes.UseCases.Salvar;
using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.Operacoes;

namespace Cash.Application.Cartoes;

/// <summary>
/// Persiste o cartão e seu limite no banco de dados, preservando vínculos históricos ao arquivar.
/// </summary>
public interface ICartaoRepository
{
    /// <summary>Grava a criação ou edição do cartão na transação da conta.</summary>
    Task<Recibo> SalvarAsync(Identidade pessoa, DadosCartao dados, CancellationToken cancellationToken);
}
