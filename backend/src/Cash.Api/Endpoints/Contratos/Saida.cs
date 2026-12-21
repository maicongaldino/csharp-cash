namespace Cash.Api.Endpoints.Contratos;

/// <summary>
/// Opções de encerramento de sessão informadas pelo cliente.
/// </summary>
/// <param name="Todas">Quando <see langword="true"/>, revoga todas as sessões ativas da conta.</param>
public sealed record Saida(bool Todas);
