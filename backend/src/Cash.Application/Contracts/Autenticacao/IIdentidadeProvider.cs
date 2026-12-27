namespace Cash.Application.Contracts.Autenticacao;

/// <summary>
/// Integra a API ao provedor externo de identidade para autenticação e rotação de credenciais.
/// </summary>
public interface IIdentidadeProvider
{
    /// <summary>Autentica o usuário com e-mail e senha e valida o token de acesso emitido.</summary>
    /// <param name="email">Endereço de e-mail da conta.</param>
    /// <param name="senha">Senha informada pelo usuário.</param>
    /// <param name="cancellationToken">Token de cancelamento da requisição.</param>
    /// <returns>Credencial validada ou <see langword="null"/> quando a autenticação falha ou o token é inválido.</returns>
    Task<Credencial?> EntrarAsync(string email, string senha, CancellationToken cancellationToken);

    /// <summary>Troca o código de autorização OAuth PKCE junto ao provedor e valida o token de acesso emitido.</summary>
    /// <param name="codigoAutorizacao">Código de autorização retornado no callback OAuth.</param>
    /// <param name="verificadorPkce">Verificador PKCE associado à tentativa de login.</param>
    /// <param name="cancellationToken">Token de cancelamento da requisição.</param>
    /// <returns>Credencial validada ou <see langword="null"/> quando a troca falha ou o token é inválido.</returns>
    Task<Credencial?> EntrarComCodigoPkceAsync(string codigoAutorizacao, string verificadorPkce, CancellationToken cancellationToken);

    /// <summary>Rotaciona o token de renovação junto ao provedor e valida o novo token de acesso.</summary>
    /// <param name="tokenRenovacao">Refresh token vigente da sessão.</param>
    /// <param name="cancellationToken">Token de cancelamento da requisição.</param>
    /// <returns>Nova credencial validada ou <see langword="null"/> quando a renovação falha.</returns>
    Task<Credencial?> RenovarAsync(string tokenRenovacao, CancellationToken cancellationToken);
}
