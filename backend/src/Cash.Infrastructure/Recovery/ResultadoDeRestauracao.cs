namespace Cash.Infrastructure.Recovery;

/// <summary>
/// Resultado auditável de uma restauração executada pela role administrativa de recuperação.
/// </summary>
/// <param name="ContasRestauradas">Quantidade de contas financeiras com nova geração atribuída.</param>
/// <param name="SessoesInvalidas">Quantidade de registros de sessão mantidos revogados e sem credencial após sanitização.</param>
/// <param name="EventosOutboxNeutralizados">Quantidade de eventos antigos da outbox neutralizados para impedir republicação.</param>
public sealed record ResultadoDeRestauracao(
    int ContasRestauradas,
    int SessoesInvalidas,
    int EventosOutboxNeutralizados);
