using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.Operacoes;
using Cash.Domain.Exceptions;
using Cash.Domain.Rules;
using Cash.Domain.ValueObjects;

namespace Cash.Application.Planejamento.UseCases.Salvar;

/// <summary>
/// Handler do caso de uso responsável por validar e salvar o planejamento financeiro único da conta.
/// </summary>
public sealed class SalvarPlanoHandler(IPlanejamentoRepository planejamentoRepository)
{
    private const int LimiteNomeObjetivo = 80;

    /// <summary>
    /// Valida as metas, o percentual e o nome do objetivo antes de persistir o planejamento.
    /// </summary>
    /// <param name="pessoa">Identidade autenticada proprietária da conta.</param>
    /// <param name="dados">Dados do planejamento e metadados de idempotência e versão otimista.</param>
    /// <param name="cancellationToken">Token de cancelamento da operação.</param>
    /// <returns>Recibo contendo identificador, nova versão e revisão da conta.</returns>
    public Task<Recibo> ExecutarAsync(
        Identidade pessoa,
        Plano dados,
        CancellationToken cancellationToken)
    {
        RegrasDeCadastro.ValidarRegistro(dados.Id, dados.VersaoEsperada);
        RegrasDeCadastro.ValidarNome(dados.NomeObjetivo, LimiteNomeObjetivo, opcional: true);
        ValidarValores(dados);

        return planejamentoRepository.SalvarAsync(pessoa, dados, cancellationToken);
    }

    private static void ValidarValores(Plano dados)
    {
        if (dados.Percentual is < 0 or > 100)
        {
            throw new RegraInvalidaException("O percentual do objetivo deve estar entre 0 e 100.");
        }

        if (dados.RendaCentavos is < 0 or > Dinheiro.LimiteCentavos
            || dados.GuardadoCentavos is < 0 or > Dinheiro.LimiteCentavos
            || dados.ObjetivoCentavos is < 0 or > Dinheiro.LimiteCentavos)
        {
            throw new RegraInvalidaException("Os valores do planejamento estão fora do limite monetário permitido.");
        }
    }
}
