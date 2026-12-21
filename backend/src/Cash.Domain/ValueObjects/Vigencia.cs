namespace Cash.Domain.ValueObjects;

/// <summary>
/// Período mensal inclusivo em que um valor se aplica a uma recorrência.
/// </summary>
/// <param name="Inicio">Primeiro dia do mês a partir do qual o valor vigora.</param>
/// <param name="Fim">Primeiro dia do último mês inclusivo da vigência, ou <see langword="null"/> se em aberto.</param>
/// <param name="Centavos">Valor da parcela em centavos durante o período.</param>
public sealed record Vigencia(DateOnly Inicio, DateOnly? Fim, long Centavos)
{
    /// <summary>
    /// Verifica se a competência mensal informada está dentro do intervalo inclusivo da vigência.
    /// </summary>
    /// <param name="mes">Competência consultada.</param>
    /// <returns><see langword="true"/> quando o mês é coberto pela vigência.</returns>
    public bool Inclui(DateOnly mes) =>
        mes >= Inicio && (Fim is null || mes <= Fim);
}
