using Cash.Application.Contracts.Autenticacao;
using Cash.Application.Contracts.Operacoes;

namespace Cash.Application.Consultas;

/// <summary>
/// Consulta os dados financeiros da conta com suporte a leitura condicional por geração e revisão.
/// </summary>
public interface IConsultaFinanceiraRepository
{
    /// <summary>
    /// Lê o snapshot de cadastros da conta, retornando <see langword="null"/> quando o cliente já possui a revisão atual.
    /// </summary>
    Task<CadastrosConta?> CadastrosAsync(
        Identidade pessoa,
        Func<Guid, long, bool> atualizado,
        CancellationToken cancellationToken);

    /// <summary>
    /// Consulta o recibo confirmado anteriormente para a chave de idempotência informada.
    /// </summary>
    Task<Recibo?> ReciboAsync(
        Identidade pessoa,
        Guid chave,
        CancellationToken cancellationToken);

    /// <summary>
    /// Lê uma página de lançamentos junto aos totais globais da conta na mesma revisão,
    /// retornando <see langword="null"/> quando a revisão já está atualizada no cliente.
    /// </summary>
    Task<Historico?> HistoricoAsync(
        Identidade pessoa,
        int pagina,
        int tamanho,
        Func<Guid, long, bool> atualizado,
        CancellationToken cancellationToken);
}
