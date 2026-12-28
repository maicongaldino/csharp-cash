namespace Cash.Application.Contracts.Autenticacao;

/// <summary>
/// Gerencia o nome/apelido e a foto de perfil associados à conta autenticada sem sobrescrever edições manuais do usuário.
/// </summary>
public interface IPerfilRepository
{
    /// <summary>Consulta o nome ou apelido atual da conta, retornando <see langword="null"/> quando ausente ou vazio.</summary>
    Task<string?> ConsultarNomeAsync(Guid usuario, CancellationToken cancellationToken);

    /// <summary>Consulta os dados de perfil (nome/apelido e foto) associados à conta autenticada.</summary>
    Task<PerfilConta> ConsultarPerfilAsync(Guid usuario, CancellationToken cancellationToken);

    /// <summary>
    /// Registra o nome inicial vindo do cadastro ou provedor OAuth apenas quando o usuário ainda não editou manualmente o perfil.
    /// </summary>
    Task SincronizarNomeInicialAsync(Guid usuario, string nome, CancellationToken cancellationToken);

    /// <summary>Salva ou limpa o nome/apelido editado manualmente pelo usuário, bloqueando sobrescritas automáticas futuras.</summary>
    Task SalvarNomeAsync(Guid usuario, string? nome, CancellationToken cancellationToken);

    /// <summary>
    /// Sincroniza a foto de perfil vinda do provedor OAuth apenas quando o usuário ainda não a editou ou removeu manualmente.
    /// </summary>
    Task SincronizarFotoInicialAsync(Guid usuario, string fotoUrl, CancellationToken cancellationToken);

    /// <summary>Salva a foto de perfil enviada manualmente pelo usuário, bloqueando sobrescritas automáticas futuras.</summary>
    Task SalvarFotoAsync(Guid usuario, string fotoUrl, CancellationToken cancellationToken);

    /// <summary>Remove a foto de perfil e marca edição manual para impedir reimportação automática em logins futuros.</summary>
    Task RemoverFotoAsync(Guid usuario, CancellationToken cancellationToken);
}
