using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Data;

/// <summary>
/// Gera scripts SQL idempotentes das migrations históricas fora do startup da API para revisão e execução com role de migração dedicada.
/// </summary>
public static class GeradorScriptMigrations
{
    /// <summary>
    /// Produz o script SQL idempotente completo para atualização a partir de banco vazio ou de qualquer migration intermediária.
    /// </summary>
    /// <param name="connectionString">String de conexão ou placeholder Npgsql para inicialização do provedor EF Core.</param>
    /// <returns>Script SQL idempotente normalizado com quebras de linha LF.</returns>
    public static string GerarIdempotente(string connectionString = "Host=127.0.0.1;Database=cash_script")
    {
        var opcoes = new DbContextOptionsBuilder<Banco>()
            .UseNpgsql(connectionString)
            .Options;

        using var banco = new Banco(opcoes);
        var migrator = banco.GetService<IMigrator>();
        var script = migrator.GenerateScript(
            fromMigration: null,
            toMigration: null,
            options: MigrationsSqlGenerationOptions.Idempotent);

        return script.Replace("\r\n", "\n", StringComparison.Ordinal).TrimEnd() + "\n";
    }
}
