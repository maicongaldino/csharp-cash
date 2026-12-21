using Cash.Domain.ValueObjects;

namespace Cash.Domain.Entities;

/// <summary>
/// Regras de vencimento e vigência de uma despesa recorrente mensal.
/// </summary>
/// <param name="Dia">Dia nominal de vencimento (1 a 31), ajustado ao último dia em meses mais curtos.</param>
/// <param name="Historico">Lista de vigências mensais associadas à recorrência.</param>
public sealed record Recorrencia(int Dia, IReadOnlyList<Vigencia> Historico)
{
    /// <summary>
    /// Calcula a data efetiva de vencimento da recorrência para o mês informado.
    /// </summary>
    /// <param name="mes">Data de referência contendo ano e mês da competência.</param>
    /// <returns>Data de vencimento ajustada ao número de dias do mês.</returns>
    public DateOnly Vencimento(DateOnly mes)
    {
        var ultimoDiaDoMes = DateTime.DaysInMonth(mes.Year, mes.Month);
        var diaEfetivo = Math.Min(Dia, ultimoDiaDoMes);
        return new DateOnly(mes.Year, mes.Month, diaEfetivo);
    }

    /// <summary>
    /// Obtém o valor vigente em centavos para a competência consultada, ou <see langword="null"/> se inativa no mês.
    /// </summary>
    /// <param name="mes">Competência consultada.</param>
    /// <returns>Valor em centavos vigente no mês, quando existir.</returns>
    public long? Valor(DateOnly mes) =>
        Historico.SingleOrDefault(vigencia => vigencia.Inclui(mes))?.Centavos;

    /// <summary>
    /// Resolve a competência efetiva de um pagamento, preservando a competência explícita quando informada.
    /// </summary>
    /// <param name="dataPagamento">Data civil em que o pagamento ocorreu.</param>
    /// <param name="competenciaInformada">Competência explícita informada pelo cliente, quando houver.</param>
    /// <returns>Primeiro dia do mês da competência efetiva.</returns>
    public static DateOnly Competencia(DateOnly dataPagamento, DateOnly? competenciaInformada) =>
        competenciaInformada ?? new DateOnly(dataPagamento.Year, dataPagamento.Month, 1);
}
