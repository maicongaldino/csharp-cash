using System.Net;
using System.Security.Cryptography;
using Cash.Application.Contracts.Autenticacao;
using Cash.Infrastructure;
using Cash.Infrastructure.Data;
using Cash.Infrastructure.Workers;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Npgsql;
using Xunit;

namespace Cash.IntegrationTests.Infraestrutura;

/// <summary>
/// Valida os critérios locais de empacotamento e migrations isoladas da CASH-0104:
/// paridade do script SQL idempotente versionado, execução com role dedicada de migração em banco vazio
/// e upgrade incremental, ausência de migrations no startup e coexistência de HTTP, SignalR e BackgroundService no mesmo processo.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class MigrationsEProcessoUnicoTests(BancoDeTestesFixture banco)
{
    private static string CaminhoScriptIdempotente =>
        Path.GetFullPath("../../../../../migrations/cash-idempotente.sql", AppContext.BaseDirectory);

    [Fact]
    public void ScriptIdempotenteVersionado_DeveCorresponderExatamenteAsMigrationsDaSolucao()
    {
        Assert.True(File.Exists(CaminhoScriptIdempotente), "Script backend/migrations/cash-idempotente.sql não encontrado.");

        var versionado = File.ReadAllText(CaminhoScriptIdempotente).Replace("\r\n", "\n", StringComparison.Ordinal);
        var gerado = GeradorScriptMigrations.GerarIdempotente();

        Assert.Equal(gerado, versionado);
    }

    [Fact]
    public async Task ScriptIdempotente_DeveAplicarComRoleDeMigracaoSeparadaEmBancoVazioEUpgradeIncrementalAsync()
    {
        var roleMigracao = "cash_migrator_" + Guid.NewGuid().ToString("N")[..8];
        var senhaMigracao = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        var roleApp = "cash_app_verif_" + Guid.NewGuid().ToString("N")[..8];
        var senhaApp = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        var bancoVazio = "cash_mig_vazio_" + Guid.NewGuid().ToString("N")[..8];
        var bancoIncremental = "cash_mig_inc_" + Guid.NewGuid().ToString("N")[..8];

        // Role dedicada de migração sem privilégio SUPERUSER e distinta da role de runtime cash_app.
        await ExecutarAdminAsync(
            $"CREATE ROLE {roleMigracao} LOGIN PASSWORD '{senhaMigracao}' NOSUPERUSER NOCREATEDB NOCREATEROLE");
        await ExecutarAdminAsync(
            $"CREATE ROLE {roleApp} LOGIN PASSWORD '{senhaApp}' IN ROLE cash_app");
        await ExecutarAdminAsync($"CREATE DATABASE {bancoVazio} OWNER {roleMigracao}");
        await ExecutarAdminAsync($"CREATE DATABASE {bancoIncremental} OWNER {roleMigracao}");

        try
        {
            var scriptIdempotente = await File.ReadAllTextAsync(CaminhoScriptIdempotente);

            // 1. Banco vazio: aplicar script com role dedicada e repetir para provar idempotência.
            await PrepararSchemaAuthParaMigradorAsync(bancoVazio, roleMigracao);
            var conexaoMigradorVazio = ConstruirConexao(bancoVazio, roleMigracao, senhaMigracao);
            await using (var migradorVazio = NpgsqlDataSource.Create(conexaoMigradorVazio))
            {
                await using (var primeira = migradorVazio.CreateCommand(scriptIdempotente))
                {
                    await primeira.ExecuteNonQueryAsync();
                }

                await using (var repeticao = migradorVazio.CreateCommand(scriptIdempotente))
                {
                    await repeticao.ExecuteNonQueryAsync();
                }

                await using var contagem = migradorVazio.CreateCommand("""SELECT count(*) FROM "__EFMigrationsHistory" """);
                Assert.Equal(11L, await contagem.ExecuteScalarAsync());
            }

            // Confirma que a role de aplicação restrita opera normalmente sob RLS no banco migrado pelo script.
            await using (var appVazio = NpgsqlDataSource.Create(ConstruirConexao(bancoVazio, roleApp, senhaApp)))
            {
                var transacao = new TransacaoDoUsuario(appVazio);
                var identidade = new Identidade(Guid.NewGuid(), Guid.NewGuid());
                var revisao = await transacao.ExecutarAsync(identidade, RevisaoDaConta.AvancarAsync, default);
                Assert.Equal(1L, revisao);
            }

            // 2. Banco em versão anterior (somente Fundacao + Isolamento): upgrade incremental preservando dados.
            await PrepararSchemaAuthParaMigradorAsync(bancoIncremental, roleMigracao);
            var conexaoMigradorInc = ConstruirConexao(bancoIncremental, roleMigracao, senhaMigracao);

            var usuarioExistente = new Identidade(Guid.NewGuid(), Guid.NewGuid());
            var cartaoExistente = Guid.NewGuid();
            await using (var contextoParcial = new Banco(new DbContextOptionsBuilder<Banco>().UseNpgsql(conexaoMigradorInc).Options))
            {
                var migrator = contextoParcial.GetService<IMigrator>();
                await migrator.MigrateAsync("20261218000200_Isolamento");
            }

            await using var appInc = NpgsqlDataSource.Create(ConstruirConexao(bancoIncremental, roleApp, senhaApp));
            var transacaoInc = new TransacaoDoUsuario(appInc);
            await transacaoInc.ExecutarAsync(
                usuarioExistente,
                async (conexao, cancellationToken) =>
                {
                    await using var inserir = new NpgsqlCommand(
                        "INSERT INTO financeiro.cartoes (id, nome) VALUES ($1, 'LegadoV2')",
                        conexao);
                    inserir.Parameters.AddWithValue(cartaoExistente);
                    await inserir.ExecuteNonQueryAsync(cancellationToken);
                    return true;
                },
                default);

            await using (var migradorInc = NpgsqlDataSource.Create(conexaoMigradorInc))
            {
                await using (var upgrade = migradorInc.CreateCommand(scriptIdempotente))
                {
                    await upgrade.ExecuteNonQueryAsync();
                }

                await using var contagem = migradorInc.CreateCommand("""SELECT count(*) FROM "__EFMigrationsHistory" """);
                Assert.Equal(11L, await contagem.ExecuteScalarAsync());
            }

            var versaoPosUpgrade = await transacaoInc.ExecutarAsync(
                usuarioExistente,
                async (conexao, cancellationToken) =>
                {
                    await using var verificarCartao = new NpgsqlCommand(
                        "SELECT versao FROM financeiro.cartoes WHERE id = $1",
                        conexao);
                    verificarCartao.Parameters.AddWithValue(cartaoExistente);
                    return (long)(await verificarCartao.ExecuteScalarAsync(cancellationToken))!;
                },
                default);
            Assert.Equal(1L, versaoPosUpgrade);
        }
        finally
        {
            await EncerrarBancoAsync(bancoVazio);
            await EncerrarBancoAsync(bancoIncremental);
            await ExecutarAdminAsync($"DROP ROLE IF EXISTS {roleApp}");
            await ExecutarAdminAsync($"DROP ROLE IF EXISTS {roleMigracao}");
        }
    }

    [Fact]
    public async Task HostUnico_DeveIniciarHttpHubEOutboxWorkerSemExecutarMigrationsNoStartupAsync()
    {
        var bancoSemMigrations = "cash_startup_" + Guid.NewGuid().ToString("N")[..8];
        await ExecutarAdminAsync($"CREATE DATABASE {bancoSemMigrations}");

        try
        {
            var conexaoVazia = new NpgsqlConnectionStringBuilder(banco.ConexaoAdmin) {
                Database = bancoSemMigrations
            }.ConnectionString;

            await using var fonteVazia = NpgsqlDataSource.Create(conexaoVazia);
            using var contexto = new ContextoHttpDeTeste();
            await using var host = contexto.CriarHost(configurar: builder =>
            {
                builder.UseSetting("Outbox:Ativa", "true");
                builder.ConfigureServices(servicos => servicos.AddSingleton(fonteVazia));
            });

            using var cliente = host.CreateClient();
            var health = await cliente.GetAsync("/health");
            Assert.Equal(HttpStatusCode.OK, health.StatusCode);

            // Confirma que o worker de outbox está registrado no mesmo processo do host HTTP e SignalR.
            var hostedServices = host.Services.GetServices<IHostedService>();
            Assert.Contains(hostedServices, servico => servico is OutboxAvisosWorker);

            // Confirma que o startup do servidor nunca cria schemas ou aplica migrations privilegiadas.
            await using var verificarSchemas = fonteVazia.CreateCommand("""
                SELECT count(*)
                FROM information_schema.schemata
                WHERE schema_name IN ('financeiro', 'privado')
                """);
            Assert.Equal(0L, await verificarSchemas.ExecuteScalarAsync());
        }
        finally
        {
            await EncerrarBancoAsync(bancoSemMigrations);
        }
    }

    private string ConstruirConexao(string database, string usuario, string senha) =>
        new NpgsqlConnectionStringBuilder(banco.ConexaoAdmin) {
            Database = database,
            Username = usuario,
            Password = senha,
            MaxPoolSize = 2
        }.ConnectionString;

    private async Task PrepararSchemaAuthParaMigradorAsync(string database, string roleMigracao)
    {
        var conexaoAdminDb = new NpgsqlConnectionStringBuilder(banco.ConexaoAdmin) {
            Database = database
        }.ConnectionString;

        await using var adminDb = NpgsqlDataSource.Create(conexaoAdminDb);
        await using var comando = adminDb.CreateCommand($"""
            CREATE SCHEMA IF NOT EXISTS auth;
            CREATE TABLE IF NOT EXISTS auth.sessions (
                id uuid PRIMARY KEY,
                user_id uuid,
                not_after timestamptz,
                created_at timestamptz NOT NULL DEFAULT now()
            );
            GRANT USAGE ON SCHEMA auth TO {roleMigracao};
            GRANT SELECT ON auth.sessions TO {roleMigracao};
            """);
        await comando.ExecuteNonQueryAsync();
    }

    private async Task ExecutarAdminAsync(string sql)
    {
        await using var comando = banco.Admin.CreateCommand(sql);
        await comando.ExecuteNonQueryAsync();
    }

    private async Task EncerrarBancoAsync(string nomeBanco)
    {
        await ExecutarAdminAsync(
            $"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '{nomeBanco}' AND pid <> pg_backend_pid()");
        await ExecutarAdminAsync($"DROP DATABASE IF EXISTS {nomeBanco}");
    }
}
