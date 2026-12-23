using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.Operacoes;
using Cash.Domain.Exceptions;
using Cash.Domain.Rules;
using Cash.Domain.ValueObjects;

namespace Cash.Application.GastosFixos.UseCases.Salvar;

/// <summary>
/// Handler do caso de uso responsável por validar e salvar um gasto fixo e sua condição a partir da competência informada.
/// </summary>
public sealed class SalvarFixoHandler(IGastoFixoRepository gastoFixoRepository)
{
    private const int LimiteDescricaoFixo = 200;

    /// <summary>
    /// Valida o cadastro da recorrência e persiste a alteração com controle de versão otimista.
    /// </summary>
    /// <param name="pessoa">Identidade autenticada proprietária da conta.</param>
    /// <param name="dados">Dados do gasto fixo, condição inicial e metadados de idempotência.</param>
    /// <param name="cancellationToken">Token de cancelamento da operação.</param>
    /// <returns>Recibo contendo identificador, nova versão e revisão da conta.</returns>
    public Task<Recibo> ExecutarAsync(
        Identidade pessoa,
        DadosFixo dados,
        CancellationToken cancellationToken)
    {
        RegrasDeCadastro.ValidarRegistro(dados.Id, dados.VersaoEsperada);
        RegrasDeCadastro.ValidarNome(dados.Descricao, LimiteDescricaoFixo);
        RegrasDeCadastro.ValidarCategoria(dados.Categoria);
        ValidarVencimentoEVigencia(dados);

        return gastoFixoRepository.SalvarAsync(pessoa, dados, cancellationToken);
    }

    private static void ValidarVencimentoEVigencia(DadosFixo dados)
    {
        if (dados.Dia is < 1 or > 31)
        {
            throw new RegraInvalidaException("O dia de vencimento deve estar entre 1 e 31.");
        }

        if (dados.Inicio == default || dados.Inicio.Day != 1)
        {
            throw new RegraInvalidaException("O início da vigência deve ser o primeiro dia do mês.");
        }

        if (dados.Fim is { Day: not 1 } || dados.Fim < dados.Inicio)
        {
            throw new RegraInvalidaException("O fim da vigência deve ser o primeiro dia do mês e não anterior ao início.");
        }

        if (dados.Centavos is <= 0 or > Dinheiro.LimiteCentavos)
        {
            throw new RegraInvalidaException("O valor do gasto fixo está fora do intervalo monetário permitido.");
        }
    }
}
