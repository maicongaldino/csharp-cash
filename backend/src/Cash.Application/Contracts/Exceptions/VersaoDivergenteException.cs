namespace Cash.Application.Contracts.Exceptions;

/// <summary>
/// Indica que a versão esperada enviada pelo cliente não corresponde ao estado atual do registro.
/// </summary>
public sealed class VersaoDivergenteException : Exception
{
    /// <summary>Cria uma exceção de conflito de versão otimista.</summary>
    public VersaoDivergenteException()
    {
    }

    /// <summary>Cria uma exceção de conflito de versão com descrição técnica interna.</summary>
    /// <param name="mensagem">Descrição técnica interna da divergência.</param>
    public VersaoDivergenteException(string mensagem)
        : base(mensagem)
    {
    }
}
