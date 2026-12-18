using Cash.Application;
using Cash.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using System.Diagnostics;
using Xunit;
using Xunit.Abstractions;

internal static class Validade
{
  public static async Task VerificarAsync(Banco banco, NpgsqlDataSource fonte, ITestOutputHelper saida)
  {
    var sessoes = new Sessoes(fonte);
    var usuario = Guid.NewGuid();
    async Task<Identidade> CriarAsync()
    {
      var id = new Identidade(usuario, Guid.NewGuid());
      await banco.Database.ExecuteSqlAsync($"INSERT INTO auth.sessions(id,user_id) VALUES ({id.Sessao},{id.Usuario})");
      return id;
    }
    var a = await CriarAsync();
    var b = await CriarAsync();
    var c = await CriarAsync();
    Assert.Equal(a, await sessoes.ConsultarAsync(a, null, default));
    Assert.Equal(b, await sessoes.ConsultarAsync(b, null, default));
    await sessoes.RevogarAsync(a, false, default);
    Assert.Null(await sessoes.ConsultarAsync(a, null, default));
    Assert.Equal(b, await sessoes.ConsultarAsync(b, null, default));
    await sessoes.RevogarAsync(b, true, default);
    Assert.Null(await sessoes.ConsultarAsync(b, null, default));
    Assert.Null(await sessoes.ConsultarAsync(c, null, default));
    var d = await CriarAsync();
    var medicoes = new List<double>();
    for (var i = 0; i < 100; i++)
    {
      var inicio = Stopwatch.GetTimestamp();
      Assert.Equal(d, await sessoes.ConsultarAsync(d, null, default));
      medicoes.Add(Stopwatch.GetElapsedTime(inicio).TotalMilliseconds);
    }
    medicoes.Sort();
    saida.WriteLine($"100 consultas, pool 1, p50={medicoes[49]:F2} ms, p95={medicoes[94]:F2} ms");
    await banco.Database.ExecuteSqlAsync($"UPDATE privado.sessoes SET atividade=now()-interval '31 minutes' WHERE id={d.Sessao}");
    Assert.Null(await sessoes.ConsultarAsync(d, null, default));
    var e = await CriarAsync();
    await banco.Database.ExecuteSqlAsync($"UPDATE auth.sessions SET created_at=now()-interval '13 hours' WHERE id={e.Sessao}");
    Assert.Null(await sessoes.ConsultarAsync(e, null, default));
  }
}
