namespace Cash.Domain.Entities;

/// <summary>
/// Representa o estado de disponibilidade de um cartão para novos vínculos financeiros.
/// </summary>
/// <param name="Arquivado">Indica se o cartão foi arquivado pelo usuário.</param>
public sealed record Cartao(bool Arquivado)
{
    /// <summary>
    /// Indica se o cartão pode receber novos lançamentos.
    /// Cartões arquivados preservam vínculos históricos, mas rejeitam novas associações.
    /// </summary>
    public bool AceitaNovoVinculo => !Arquivado;
}
