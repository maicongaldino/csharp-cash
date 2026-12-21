namespace Cash.Application.Contratos.Autenticacao;

/// <summary>
/// Verifica passivamente se uma sessão permanece válida sem estender sua janela de inatividade.
/// </summary>
public interface IValidadeSessaoRepository
{
    /// <summary>
    /// Indica se a sessão continua ativa para recebimento de avisos em tempo real.
    /// </summary>
    /// <param name="pessoa">Identidade associada à conexão ativa.</param>
    /// <param name="cancellationToken">Token de cancelamento da verificação.</param>
    /// <returns><see langword="true"/> quando a sessão não foi revogada nem expirou.</returns>
    Task<bool> AtivaAsync(Identidade pessoa, CancellationToken cancellationToken);
}
