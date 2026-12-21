using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Cash.Infrastructure.Data;

/// <summary>
/// Fábrica de design-time para permitir geração de scripts EF Core (<c>dotnet ef migrations script --idempotent</c>)
/// sem iniciar o host HTTP nem executar migrations automaticamente no startup da API.
/// </summary>
public sealed class BancoDesignTimeFactory : IDesignTimeDbContextFactory<Banco>
{
    /// <inheritdoc/>
    public Banco CreateDbContext(string[] args)
    {
        var conexao = Environment.GetEnvironmentVariable("CASH_MIGRATION_DB")
            ?? "Host=127.0.0.1;Database=cash_design_time";

        var opcoes = new DbContextOptionsBuilder<Banco>()
            .UseNpgsql(conexao)
            .Options;

        return new Banco(opcoes);
    }
}
