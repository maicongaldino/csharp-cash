namespace Cash.Api.Configurations;

/// <summary>
/// Configura provedores e filtros de log evitando registro de tokens, cookies, consultas SQL ou dados financeiros sensíveis.
/// </summary>
internal static class LogsConfiguration
{
    /// <summary>Configura console simples suprimindo logs verbosos de infraestrutura que poderiam vazar credenciais.</summary>
    internal static void ConfigurarLogs(this WebApplicationBuilder builder)
    {
        builder.Logging.ClearProviders();
        builder.Logging.AddSimpleConsole();
        builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.None);
        builder.Logging.AddFilter("Microsoft.IdentityModel", LogLevel.None);
        builder.Logging.AddFilter("Npgsql", LogLevel.None);
        builder.Logging.AddFilter("System.Net.Http", LogLevel.None);
    }
}
