using Cash.Api.Hubs;
using Cash.Application.Contracts.TempoReal;

namespace Cash.Api.Configurations;

/// <summary>
/// Registra o hub SignalR, o registro local de conexões ativas e o serviço de notificação com revalidação de sessão.
/// </summary>
internal static class TempoRealConfiguration
{
    /// <summary>Registra os componentes de tempo real pertencentes à camada da API.</summary>
    internal static void RegistrarTempoReal(this WebApplicationBuilder builder)
    {
        builder.Services.AddSignalR();
        builder.Services.AddSingleton<ConexoesAtivasRegistry>();
        builder.Services.AddScoped<INotificacaoTempoRealService, SignalRNotificacaoService>();
    }
}
