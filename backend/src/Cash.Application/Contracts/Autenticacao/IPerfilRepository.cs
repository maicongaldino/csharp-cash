namespace Cash.Application.Contracts.Autenticacao;

/// <summary>
/// Gerencia o nome ou apelido associado à conta autenticada sem sobrescrever edições manuais do usuário.
/// </summary>
public interface IPerfilRepository
{
    /// <summary>Consulta o nome ou apelido atual da conta, retornando <see langword="null"/> quando ausente ou vazio.</summary>
    Task<string?> ConsultarNomeAsync(Guid usuario, CancellationToken cancellationToken);

    /// <summary>
    /// Registra o nome inicial vindo do cadastro ou provedor OAuth apenas quando o usuário ainda não editou manualmente o perfil.
    /// </summary>
    Task SincronizarNomeInicialAsync(Guid usuario, string nome, CancellationToken cancellationToken);

    /// <summary>Salva ou limpa o nome/apelido editado manualmente pelo usuário, bloqueando sobrescritas automáticas futuras.</summary>
    Task SalvarNomeAsync(Guid usuario, string? nome, CancellationToken cancellationToken);
}
