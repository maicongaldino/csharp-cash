namespace Cash.Application.Contratos.Falhas;

/// <summary>
/// Indica que a chave de idempotência já identifica outro conteúdo ou que a parcela já foi paga.
/// </summary>
public sealed class Conflito : Exception
{
    /// <summary>Cria uma exceção de conflito financeiro.</summary>
    public Conflito()
    {
    }

    /// <summary>Cria uma exceção de conflito financeiro com descrição técnica interna.</summary>
    /// <param name="mensagem">Descrição técnica interna do conflito.</param>
    public Conflito(string mensagem)
        : base(mensagem)
    {
    }
}
