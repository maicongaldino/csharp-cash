namespace Cash.Domain.Exceptions;

/// <summary>
/// Indica uma violação de regra financeira ou de cadastro que impede a operação.
/// </summary>
public sealed class RegraInvalidaException : Exception
{
    /// <summary>Cria uma exceção sem detalhamento adicional.</summary>
    public RegraInvalidaException()
    {
    }

    /// <summary>Cria uma exceção descrevendo internamente a regra violada.</summary>
    /// <param name="mensagem">Descrição técnica interna da violação.</param>
    public RegraInvalidaException(string mensagem)
        : base(mensagem)
    {
    }
}
