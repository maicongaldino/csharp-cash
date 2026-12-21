using Xunit.Abstractions;
using Cash.Application;
using Cash.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;

public class SessoesTests(ITestOutputHelper saida)
{
  [Fact]
  public async Task RevogacaoEIsolamento()
  {
    var conexao = Environment.GetEnvironmentVariable("CASH_TEST_DB")
        ?? throw new InvalidOperationException("Informe CASH_TEST_DB para PostgreSQL descartável.");
    if (Environment.GetEnvironmentVariable("CASH_REPLICA") is string dados)
    {
      await Rotacao.VerificarReplicaAsync(conexao, dados);
      saida.WriteLine("REPLICA_VERIFICADA");
      return;
    }
    var config = new NpgsqlConnectionStringBuilder(conexao);
    Assert.Equal("cash_test", config.Database);
    Assert.Contains(config.Host, new[] { "127.0.0.1", "localhost" });
    await using var admin = NpgsqlDataSource.Create(conexao);
    await using var preparo = admin.CreateCommand("""
            DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='cash_app') THEN
                CREATE ROLE cash_app NOLOGIN;
            END IF; END $$;
            CREATE SCHEMA IF NOT EXISTS auth;
            CREATE TABLE IF NOT EXISTS auth.sessions(id uuid PRIMARY KEY,user_id uuid,not_after timestamptz);
            ALTER TABLE auth.sessions ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
            """);
    await preparo.ExecuteNonQueryAsync();
    await using var banco = new Banco(new DbContextOptionsBuilder<Banco>().UseNpgsql(conexao).Options);
    await banco.Database.MigrateAsync();
    Assert.Empty(await banco.Database.GetPendingMigrationsAsync());
    var a = new Identidade(Guid.NewGuid(), Guid.NewGuid());
    var b = new Identidade(Guid.NewGuid(), Guid.NewGuid());
    foreach (var pessoa in new[] { a, b })
    {
      await banco.Database.ExecuteSqlAsync($"INSERT INTO auth.sessions(id,user_id) VALUES ({pessoa.Sessao},{pessoa.Usuario})");
      await banco.Database.ExecuteSqlAsync($"INSERT INTO privado.sessoes(id,usuario) VALUES ({pessoa.Sessao},{pessoa.Usuario})");
    }
    config.MaxPoolSize = 1;
    config.Username = "cash_teste_" + Guid.NewGuid().ToString("N");
    config.Password = Convert.ToHexString(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
    // Apenas no cluster efêmero exclusivo desta suíte.
    await using var login = admin.CreateCommand($"CREATE ROLE {config.Username} LOGIN PASSWORD '{config.Password}' IN ROLE cash_app");
    await login.ExecuteNonQueryAsync();
    try
    {
      await using var app = NpgsqlDataSource.Create(config.ConnectionString);
      await LoginWeb.VerificarAsync(admin, app);
      await Isolamento.VerificarAsync(admin, app, a, b);
      await Revisoes.VerificarAsync(app, config.ConnectionString, a, b);
      await RegistrosFinanceiros.VerificarAsync(banco, app, config.ConnectionString);
      await new EntradaTests().VerificarFinanceiroAsync(app);
      await new EntradaTests().VerificarAvisosAsync(app, banco);
      await Rotacao.VerificarAsync(admin, app, config.ConnectionString);
      await Validade.VerificarAsync(banco, app, saida);
      var sessoes = new Sessoes(app);
      Assert.Equal(a, await sessoes.ConsultarAsync(a, null, default));
      Assert.Null(await sessoes.ConsultarAsync(new(b.Usuario, a.Sessao), null, default));
      await sessoes.RevogarAsync(a, false, default);
      Assert.Null(await sessoes.ConsultarAsync(a, null, default));
      Assert.Equal(b, await sessoes.ConsultarAsync(b, null, default));
      await banco.Database.ExecuteSqlAsync($"DELETE FROM auth.sessions WHERE id={b.Sessao}");
      Assert.Null(await sessoes.ConsultarAsync(b, null, default));
    }
    finally
    {
      await using var encerrar = admin.CreateCommand($"DROP ROLE {config.Username}");
      await encerrar.ExecuteNonQueryAsync();
    }
  }
}
