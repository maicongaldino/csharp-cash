using System.Security.Cryptography;
using Cash.Application.Contracts.Autenticacao;
using Cash.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;

namespace Cash.IntegrationTests.TestHelpers;

/// <summary>
/// Prepara o banco PostgreSQL 18 descartável uma única vez por execução da suíte,
/// aplicando migrations históricas e criando uma role de aplicação sem privilégios administrativos.
/// </summary>
public sealed class BancoDeTestesFixture : IAsyncLifetime
{
    private string? _nomeRoleApp;
    private bool _inicializado;

    /// <summary>Fonte de conexões administrativas usada apenas para preparação e limpeza de fixtures de teste.</summary>
    public NpgsqlDataSource Admin { get; private set; } = null!;

    /// <summary>Fonte de conexões da role de aplicação com pool unitário para provar isolamento de RLS sob reutilização.</summary>
    public NpgsqlDataSource App { get; private set; } = null!;

    /// <summary>String de conexão administrativa validada do banco descartável.</summary>
    public string ConexaoAdmin { get; private set; } = string.Empty;

    /// <summary>String de conexão da role de aplicação para abrir fontes paralelas em cenários concorrentes.</summary>
    public string ConexaoApp { get; private set; } = string.Empty;

    /// <inheritdoc/>
    public async Task InitializeAsync()
    {
        if (Environment.GetEnvironmentVariable("CASH_REPLICA") is not null)
        {
            return;
        }

        ConexaoAdmin = Environment.GetEnvironmentVariable("CASH_TEST_DB")
            ?? throw new InvalidOperationException("Informe CASH_TEST_DB para PostgreSQL descartável.");

        var config = new NpgsqlConnectionStringBuilder(ConexaoAdmin);
        Assert.Equal("cash_test", config.Database);
        Assert.Contains(config.Host, new[] { "127.0.0.1", "localhost" });

        Admin = NpgsqlDataSource.Create(ConexaoAdmin);
        await PrepararSchemaDeAutenticacaoAsync();
        await AplicarMigrationsAsync();

        _nomeRoleApp = "cash_teste_" + Guid.NewGuid().ToString("N");
        var senhaEfemera = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));

        // Apenas no cluster descartável exclusivo desta suíte.
        await using (var criarRole = Admin.CreateCommand(
            $"CREATE ROLE {_nomeRoleApp} LOGIN PASSWORD '{senhaEfemera}' IN ROLE cash_app"))
        {
            await criarRole.ExecuteNonQueryAsync();
        }

        config.MaxPoolSize = 1;
        config.Username = _nomeRoleApp;
        config.Password = senhaEfemera;

        ConexaoApp = config.ConnectionString;
        App = NpgsqlDataSource.Create(ConexaoApp);
        _inicializado = true;
    }

    /// <inheritdoc/>
    public async Task DisposeAsync()
    {
        if (!_inicializado)
        {
            return;
        }

        await App.DisposeAsync();

        if (_nomeRoleApp is not null)
        {
            await using var encerrar = Admin.CreateCommand($"DROP ROLE {_nomeRoleApp}");
            await encerrar.ExecuteNonQueryAsync();
        }

        await Admin.DisposeAsync();
    }

    /// <summary>Cria um contexto EF Core conectado como administrador para asserções e cenários de fixture.</summary>
    public Banco CriarContextoAdmin() =>
        new(new DbContextOptionsBuilder<Banco>().UseNpgsql(ConexaoAdmin).Options);

    /// <summary>Abre uma nova fonte de conexões com a role de aplicação para simular réplicas ou concorrência real.</summary>
    public NpgsqlDataSource CriarNovaFonteApp() =>
        NpgsqlDataSource.Create(ConexaoApp);

    /// <summary>Insere uma sessão ativa na tabela <c>auth.sessions</c> simulando sessão válida no Supabase Auth.</summary>
    public async Task InserirSessaoAuthAsync(Identidade identidade, CancellationToken cancellationToken = default)
    {
        await using var comando = Admin.CreateCommand(
            "INSERT INTO auth.sessions (id, user_id) VALUES ($1, $2)");
        comando.Parameters.AddWithValue(identidade.Sessao);
        comando.Parameters.AddWithValue(identidade.Usuario);
        await comando.ExecuteNonQueryAsync(cancellationToken);
    }

    /// <summary>Insere o par de registros em <c>auth.sessions</c> e <c>privado.sessoes</c> para a identidade informada.</summary>
    public async Task InserirSessaoCompletaAsync(Identidade identidade, CancellationToken cancellationToken = default)
    {
        await InserirSessaoAuthAsync(identidade, cancellationToken);

        await using var comando = Admin.CreateCommand(
            "INSERT INTO privado.sessoes (id, usuario) VALUES ($1, $2)");
        comando.Parameters.AddWithValue(identidade.Sessao);
        comando.Parameters.AddWithValue(identidade.Usuario);
        await comando.ExecuteNonQueryAsync(cancellationToken);
    }

    private async Task PrepararSchemaDeAutenticacaoAsync()
    {
        await using var preparo = Admin.CreateCommand("""
            DO $$ BEGIN
                IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cash_app') THEN
                    CREATE ROLE cash_app NOLOGIN;
                END IF;
            END $$;
            CREATE SCHEMA IF NOT EXISTS auth;
            CREATE TABLE IF NOT EXISTS auth.sessions (
                id uuid PRIMARY KEY,
                user_id uuid,
                not_after timestamptz
            );
            ALTER TABLE auth.sessions
                ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
            """);
        await preparo.ExecuteNonQueryAsync();
    }

    private async Task AplicarMigrationsAsync()
    {
        await using var banco = CriarContextoAdmin();
        await banco.Database.MigrateAsync();
        Assert.Empty(await banco.Database.GetPendingMigrationsAsync());
    }
}
