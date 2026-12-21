namespace Cash.Domain;

/// <summary>
/// Indica uma violação de regra financeira ou de cadastro que impede a operação.
/// </summary>
public sealed class RegraInvalida : Exception
{
    /// <summary>Cria uma exceção sem detalhamento adicional.</summary>
    public RegraInvalida()
    {
    }

    /// <summary>Cria uma exceção descrevendo internamente a regra violada.</summary>
    /// <param name="mensagem">Descrição técnica interna da violação.</param>
    public RegraInvalida(string mensagem)
        : base(mensagem)
    {
    }
}
