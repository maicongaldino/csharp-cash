namespace Cash.Api.Endpoints.Contracts;

/// <summary>
/// Credenciais de entrada por e-mail e senha recebidas pelo fluxo BFF Web.
/// </summary>
public sealed record Login(string Email, string Senha);
