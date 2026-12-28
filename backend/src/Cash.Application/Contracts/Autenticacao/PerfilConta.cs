namespace Cash.Application.Contracts.Autenticacao;

/// <summary>
/// Representa os dados públicos do perfil associados à conta autenticada.
/// </summary>
/// <param name="Nome">Nome ou apelido atual da conta, ou <see langword="null"/> quando ausente.</param>
/// <param name="FotoUrl">URL HTTPS validada da foto de perfil, ou <see langword="null"/> quando ausente ou removida.</param>
public sealed record PerfilConta(string? Nome, string? FotoUrl);
