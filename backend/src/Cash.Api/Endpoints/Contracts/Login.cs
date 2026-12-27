namespace Cash.Api.Endpoints.Contracts;

/// <summary>
/// Credenciais de entrada por e-mail e senha recebidas pelo fluxo BFF Web.
/// </summary>
/// <param name="Email">E-mail da conta.</param>
/// <param name="Senha">Senha informada pelo usuário.</param>
/// <param name="CaptchaToken">Token Cloudflare Turnstile obrigatório após atingir o limite adaptativo de falhas.</param>
public sealed record Login(string Email, string Senha, string? CaptchaToken = null);
