using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.Falhas;
using Cash.Application.Contratos.Lancamentos;
using Cash.Application.Contratos.Operacoes;
using Cash.Domain;

namespace Cash.Application.GastosFixos;

/// <summary>
/// Caso de uso que registra o pagamento de uma competência de gasto fixo usando a condição vigente na transação.
/// </summary>
public sealed class RegistrarPagamento(IRegistroLancamento registroLancamento, TimeProvider relogio)
{
    /// <summary>
    /// Valida a competência, confere a versão e vigência do gasto fixo e registra a despesa correspondente.
    /// </summary>
    /// <param name="pessoa">Identidade autenticada proprietária da conta.</param>
    /// <param name="entrada">Dados do pagamento e chave de idempotência.</param>
    /// <param name="cancellationToken">Token de cancelamento da operação.</param>
    /// <returns>Recibo confirmado da operação.</returns>
    public Task<Recibo> ExecutarAsync(
        Identidade pessoa,
        Pagamento entrada,
        CancellationToken cancellationToken) =>
        registroLancamento.ExecutarAsync(
            pessoa,
            entrada.Chave,
            entrada,
            (consulta, token) => PrepararLancamentoAsync(entrada, consulta, token),
            cancellationToken);

    private async Task<Lancamento> PrepararLancamentoAsync(
        Pagamento entrada,
        IConsultaVigencia consulta,
        CancellationToken cancellationToken)
    {
        var competencia = entrada.Competencia;
        if (competencia == default || competencia.Day != 1)
        {
            throw new RegraInvalida("A competência do pagamento deve corresponder ao primeiro dia do mês.");
        }

        var condicao = await consulta.BuscarAsync(entrada.Fixo, competencia, cancellationToken)
            ?? throw new RegraInvalida("Nenhuma condição vigente encontrada para o gasto fixo na competência informada.");

        if (entrada.VersaoEsperada != condicao.Versao)
        {
            throw new VersaoDivergente("A versão do gasto fixo divergiu da versão esperada pelo cliente.");
        }

        if (!condicao.Vigencia.Inclui(competencia))
        {
            throw new RegraInvalida("A competência informada está fora da vigência do gasto fixo.");
        }

        var dataEfetiva = entrada.Data ?? Lancamento.Hoje(relogio);

        return new Lancamento(
            entrada.Id,
            Lancamento.TipoDespesa,
            condicao.Descricao,
            condicao.Categoria,
            condicao.Vigencia.Centavos,
            dataEfetiva,
            entrada.Meio,
            entrada.Cartao,
            entrada.Fixo,
            competencia);
    }
}
