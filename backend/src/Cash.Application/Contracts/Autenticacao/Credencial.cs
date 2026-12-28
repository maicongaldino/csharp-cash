namespace Cash.Application.Contracts.Autenticacao;

/// <summary>
/// Vincula a identidade já validada à credencial de renovação emitida pelo provedor de autenticação.
/// </summary>
/// <param name="Identidade">Usuário e sessão autenticados.</param>
/// <param name="Renovacao">Refresh token retornado pelo provedor, mantido exclusivamente no servidor para sessões Web.</param>
/// <param name="NomeSugerido">Nome ou apelido opcional extraído dos metadados do provedor para sincronização inicial.</param>
/// <param name="FotoUrlSugerida">URL opcional e validada da foto de perfil extraída dos metadados do provedor.</param>
public sealed record Credencial(
    Identidade Identidade,
    string Renovacao,
    string? NomeSugerido = null,
    string? FotoUrlSugerida = null);
