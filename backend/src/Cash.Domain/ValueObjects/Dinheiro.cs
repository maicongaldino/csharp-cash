namespace Cash.Domain.ValueObjects;

/// <summary>
/// Operações monetárias exatas em centavos inteiros, alinhadas aos limites de precisão do cliente.
/// </summary>
public static class Dinheiro
{
    /// <summary>
    /// Limite máximo seguro em centavos para preservar exatidão entre backend e cliente JavaScript.
    /// </summary>
    public const long LimiteCentavos = 4_503_599_627_370_495;

    /// <summary>
    /// Converte um valor em reais para centavos usando arredondamento metade para longe de zero.
    /// </summary>
    /// <param name="reais">Valor não negativo em reais.</param>
    /// <returns>Quantidade equivalente em centavos inteiros.</returns>
    /// <exception cref="ArgumentOutOfRangeException">Quando o valor é negativo ou ultrapassa <see cref="LimiteCentavos"/>.</exception>
    public static long Centavos(decimal reais)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(reais);
        var arredondado = decimal.Round(reais * 100, 0, MidpointRounding.AwayFromZero);
        return ValidarIntervalo(checked((long)arredondado));
    }

    /// <summary>
    /// Soma uma sequência de valores em centavos verificando o teto monetário a cada parcela.
    /// </summary>
    /// <param name="valores">Parcelas não negativas em centavos.</param>
    /// <returns>Soma validada em centavos.</returns>
    /// <exception cref="ArgumentOutOfRangeException">Quando alguma parcela ou o total excede <see cref="LimiteCentavos"/>.</exception>
    public static long Somar(IEnumerable<long> valores)
    {
        long total = 0;

        foreach (var parcela in valores)
        {
            var parcelaValidada = ValidarIntervalo(parcela);
            total = ValidarIntervalo(total + parcelaValidada);
        }

        return total;
    }

    /// <summary>
    /// Estima quantos meses são necessários para atingir o objetivo financeiro a partir da renda e do percentual de aporte.
    /// </summary>
    /// <param name="rendaCentavos">Renda mensal em centavos.</param>
    /// <param name="objetivoCentavos">Meta financeira em centavos.</param>
    /// <param name="saldoCentavos">Valor já guardado em centavos.</param>
    /// <param name="percentualAporte">Percentual mensal da renda destinado ao objetivo, entre 0 e 100.</param>
    /// <returns>
    /// Zero quando o saldo já atinge o objetivo, <see langword="null"/> quando o aporte mensal arredondado é zero,
    /// ou a quantidade de meses arredondada para cima.
    /// </returns>
    /// <exception cref="ArgumentOutOfRangeException">Quando o percentual está fora de 0 a 100 ou algum valor monetário é inválido.</exception>
    public static int? MesesParaObjetivo(
        long rendaCentavos,
        long objetivoCentavos,
        long saldoCentavos,
        decimal percentualAporte)
    {
        if (percentualAporte is < 0 or > 100)
        {
            throw new ArgumentOutOfRangeException(nameof(percentualAporte));
        }

        var restante = ValidarIntervalo(objetivoCentavos) - ValidarIntervalo(saldoCentavos);
        var aporteMensal = decimal.Round(
            ValidarIntervalo(rendaCentavos) * percentualAporte / 100,
            0,
            MidpointRounding.AwayFromZero);

        if (restante <= 0)
        {
            return 0;
        }

        return aporteMensal == 0
            ? null
            : checked((int)decimal.Ceiling(restante / aporteMensal));
    }

    private static long ValidarIntervalo(long centavos)
    {
        if (centavos is < 0 or > LimiteCentavos)
        {
            throw new ArgumentOutOfRangeException(nameof(centavos));
        }

        return centavos;
    }
}
