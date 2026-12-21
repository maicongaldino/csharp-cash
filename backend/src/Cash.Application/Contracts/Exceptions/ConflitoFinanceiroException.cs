namespace Cash.Application.Contracts.Exceptions;

/// <summary>
/// Indica que a chave de idempotência já identifica outro conteúdo ou que a parcela já foi paga.
/// </summary>
public sealed class ConflitoFinanceiroException : Exception
{
    /// <summary>Cria uma exceção de conflito financeiro.</summary>
    public ConflitoFinanceiroException()
    {
    }

    /// <summary>Cria uma exceção de conflito financeiro com descrição técnica interna.</summary>
    /// <param name="mensagem">Descrição técnica interna do conflito.</param>
    public ConflitoFinanceiroException(string mensagem)
        : base(mensagem)
    {
    }
}
