namespace Cash.Application.Contratos.Autenticacao;

/// <summary>
/// Abre e renova sessões Web BFF mantendo o refresh token cifrado exclusivamente no servidor.
/// </summary>
public interface ISessaoWebService
{
    /// <summary>
    /// Persiste a sessão Web com credencial cifrada e gera uma referência opaca para o cookie HttpOnly.
    /// </summary>
    /// <param name="credencial">Identidade e refresh token validados pelo provedor.</param>
    /// <param name="cancellationToken">Token de cancelamento da requisição.</param>
    /// <returns>Valor opaco do cookie em base64url ou <see langword="null"/> se a sessão não estiver ativa.</returns>
    Task<string?> AbrirAsync(Credencial credencial, CancellationToken cancellationToken);

    /// <summary>
    /// Executa a rotação coordenada da credencial Web evitando corrida entre múltiplas instâncias.
    /// </summary>
    /// <param name="identidade">Sessão Web autenticada.</param>
    /// <param name="cancellationToken">Token de cancelamento da requisição.</param>
    /// <returns><see langword="true"/> quando a renovação é concluída e persistida com sucesso.</returns>
    Task<bool> RenovarAsync(Identidade identidade, CancellationToken cancellationToken);
}
