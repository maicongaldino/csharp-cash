using Cash.Api.TempoReal;
using Cash.Application.Contratos.TempoReal;

namespace Cash.Api.Configuracao;

/// <summary>
/// Registra o hub SignalR, o registro local de conexões ativas e o notificador com revalidação de sessão.
/// </summary>
internal static class ConfiguracaoTempoReal
{
    /// <summary>Registra os componentes de tempo real pertencentes à camada da API.</summary>
    internal static void RegistrarTempoReal(this WebApplicationBuilder builder)
    {
        builder.Services.AddSignalR();
        builder.Services.AddSingleton<ConexoesAtivas>();
        builder.Services.AddScoped<INotificador, NotificadorSignalR>();
    }
}
