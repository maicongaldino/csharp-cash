using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.Operacoes;
using Cash.Domain.Exceptions;
using Cash.Domain.Rules;
using Cash.Domain.ValueObjects;

namespace Cash.Application.Cartoes.UseCases.Salvar;

/// <summary>
/// Handler do caso de uso responsável por validar e persistir a criação ou edição de um cartão da conta.
/// </summary>
public sealed class SalvarCartaoHandler(ICartaoRepository cartaoRepository)
{
    private const int LimiteNomeCartao = 100;

    /// <summary>
    /// Valida as regras do cartão e solicita sua persistência transacional.
    /// </summary>
    /// <param name="pessoa">Identidade autenticada proprietária da conta.</param>
    /// <param name="dados">Dados do cartão e metadados de idempotência e versão otimista.</param>
    /// <param name="cancellationToken">Token de cancelamento da operação.</param>
    /// <returns>Recibo contendo identificador, nova versão e revisão da conta.</returns>
    public Task<Recibo> ExecutarAsync(
        Identidade pessoa,
        DadosCartao dados,
        CancellationToken cancellationToken)
    {
        RegrasDeCadastro.ValidarRegistro(dados.Id, dados.VersaoEsperada);
        RegrasDeCadastro.ValidarNome(dados.Nome, LimiteNomeCartao);

        if (dados.LimiteCentavos is < 0 or > Dinheiro.LimiteCentavos)
        {
            throw new RegraInvalidaException("O limite do cartão está fora do intervalo monetário permitido.");
        }

        return cartaoRepository.SalvarAsync(pessoa, dados, cancellationToken);
    }
}
