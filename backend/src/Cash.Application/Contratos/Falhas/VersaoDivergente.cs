namespace Cash.Application.Contratos.Falhas;

/// <summary>
/// Indica que a versão esperada enviada pelo cliente não corresponde ao estado atual do registro.
/// </summary>
public sealed class VersaoDivergente : Exception
{
    /// <summary>Cria uma exceção de conflito de versão otimista.</summary>
    public VersaoDivergente()
    {
    }

    /// <summary>Cria uma exceção de conflito de versão com descrição técnica interna.</summary>
    /// <param name="mensagem">Descrição técnica interna da divergência.</param>
    public VersaoDivergente(string mensagem)
        : base(mensagem)
    {
    }
}
