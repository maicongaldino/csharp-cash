namespace Cash.Application.Contracts.Autenticacao;

/// <summary>
/// Consulta, atualiza a janela de atividade e revoga sessões Web e Bearer da conta.
/// </summary>
public interface ISessaoRepository
{
    /// <summary>
    /// Garante o registro de uma sessão Bearer ativa e renova sua marca de atividade.
    /// </summary>
    /// <param name="identidade">Identidade extraída de um JWT Bearer já validado criptograficamente.</param>
    /// <param name="cancellationToken">Token de cancelamento da requisição.</param>
    /// <returns>Identidade confirmada ou <see langword="null"/> se a sessão estiver revogada, expirada ou inativa.</returns>
    Task<Identidade?> ConsultarPorBearerAsync(Identidade identidade, CancellationToken cancellationToken);

    /// <summary>
    /// Resolve uma sessão Web ativa pelo hash SHA-256 do cookie opaco e renova sua marca de atividade.
    /// </summary>
    /// <param name="hashReferencia">Hash SHA-256 do valor opaco do cookie de sessão.</param>
    /// <param name="cancellationToken">Token de cancelamento da requisição.</param>
    /// <returns>Identidade confirmada ou <see langword="null"/> se o cookie não corresponder a uma sessão ativa.</returns>
    Task<Identidade?> ConsultarPorHashCookieAsync(byte[] hashReferencia, CancellationToken cancellationToken);

    /// <summary>
    /// Revoga a sessão atual ou todas as sessões do usuário, incluindo uma barreira temporal para revogação global.
    /// </summary>
    /// <param name="identidade">Identidade da sessão que solicita o encerramento.</param>
    /// <param name="todas">Quando <see langword="true"/>, revoga todas as sessões da conta.</param>
    /// <param name="cancellationToken">Token de cancelamento da requisição.</param>
    Task RevogarAsync(Identidade identidade, bool todas, CancellationToken cancellationToken);

    /// <summary>
    /// Remove definitivamente todos os dados financeiros e registros de sessão do usuário no banco da aplicação.
    /// </summary>
    /// <param name="usuario">Identificador do titular da conta a ser excluída.</param>
    /// <param name="cancellationToken">Token de cancelamento da operação.</param>
    Task ExcluirDadosUsuarioAsync(Guid usuario, CancellationToken cancellationToken);
}
