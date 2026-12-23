namespace Cash.Application.Contracts.Autenticacao;

/// <summary>Operações de conta que dispensam uma sessão Web aberta.</summary>
public interface IContaProvider
{
    /// <summary>Solicita confirmação sem expor o resultado do cadastro.</summary>
    Task RegistrarAsync(string email, string senha, CancellationToken cancellationToken);

    /// <summary>Solicita novo código de cadastro ou recuperação.</summary>
    Task SolicitarCodigoAsync(string email, bool recuperacao, CancellationToken cancellationToken);

    /// <summary>Confirma o cadastro sem iniciar sessão Web.</summary>
    Task<bool> ConfirmarAsync(string email, string codigo, CancellationToken cancellationToken);

    /// <summary>Valida o código e altera a senha com revogação global.</summary>
    Task<bool> RedefinirAsync(string email, string codigo, string senha, ISessaoRepository sessoes, CancellationToken cancellationToken);
}
