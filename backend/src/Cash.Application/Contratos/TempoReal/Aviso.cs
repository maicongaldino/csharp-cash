namespace Cash.Application.Contratos.TempoReal;

/// <summary>
/// Notificação leve enviada via SignalR indicando qual revisão consultar sem expor valores ou descrições financeiras.
/// </summary>
/// <param name="Nome">Nome do evento entregue ao cliente (ex.: <c>ContaAlterada</c>).</param>
/// <param name="Versao">Versão do formato do evento.</param>
/// <param name="Id">Identificador único do evento na outbox.</param>
/// <param name="Geracao">Geração da sequência de revisões da conta.</param>
/// <param name="Revisao">Número da revisão disponível para reconciliação HTTP.</param>
public sealed record Aviso(string Nome, int Versao, Guid Id, Guid Geracao, long Revisao);
