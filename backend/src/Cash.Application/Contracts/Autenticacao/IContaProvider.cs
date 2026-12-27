namespace Cash.Application.Contracts.Autenticacao;

/// <summary>Operações de conta que dispensam uma sessão Web aberta.</summary>
public interface IContaProvider
{
    /// <summary>Solicita confirmação sem expor o resultado do cadastro.</summary>
    Task RegistrarAsync(string email, string senha, string? nome, CancellationToken cancellationToken);

    /// <summary>Solicita novo código de cadastro ou recuperação.</summary>
    Task SolicitarCodigoAsync(string email, bool recuperacao, CancellationToken cancellationToken);

    /// <summary>Confirma o cadastro sem iniciar sessão Web.</summary>
    Task<bool> ConfirmarAsync(string email, string codigo, CancellationToken cancellationToken);

    /// <summary>Valida o código e altera a senha com revogação global.</summary>
    Task<bool> RedefinirAsync(string email, string codigo, string senha, ISessaoRepository sessoes, CancellationToken cancellationToken);

    /// <summary>Envia código de verificação por e-mail para confirmar a exclusão definitiva da conta autenticada.</summary>
    /// <returns><see langword="true"/> quando o código foi solicitado; <see langword="false"/> quando o provedor limitou a taxa.</returns>
    Task<bool> SolicitarExclusaoAsync(Guid usuario, CancellationToken cancellationToken);

    /// <summary>Valida o código de e-mail, revoga sessões, remove dados da aplicação e exclui a conta no provedor de identidade.</summary>
    /// <returns><see langword="true"/> quando a conta foi excluída definitivamente; <see langword="false"/> quando o código é inválido ou não corresponde ao titular.</returns>
    Task<bool> ConfirmarExclusaoAsync(Identidade identidade, string codigo, ISessaoRepository sessoes, CancellationToken cancellationToken);
}
