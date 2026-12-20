using Cash.Application;
using Cash.Infrastructure;
using Npgsql;
using Xunit;

internal static class Isolamento
{
  public static async Task VerificarAsync(NpgsqlDataSource admin, NpgsqlDataSource app, Identidade a, Identidade b)
  {
    await using var fixture = admin.CreateCommand("""
      CREATE TABLE IF NOT EXISTS financeiro.vinculo_teste(
        usuario uuid DEFAULT financeiro.usuario() NOT NULL,
        cartao uuid NOT NULL,
        FOREIGN KEY (usuario,cartao) REFERENCES financeiro.cartoes(usuario,id)
      );
      GRANT INSERT ON financeiro.vinculo_teste TO cash_app;
      """);
    await fixture.ExecuteNonQueryAsync();
    var unidade = new TransacaoDoUsuario(app);
    var cartao = Guid.NewGuid();
    await using var semContexto = app.CreateCommand("SELECT count(*) FROM financeiro.cartoes");
    Assert.Equal(0L, await semContexto.ExecuteScalarAsync());
    var pid = await unidade.ExecutarAsync(a, async (cn, ct) =>
    {
      await using var cmd = new NpgsqlCommand("INSERT INTO financeiro.cartoes(id,nome) VALUES ($1,'Exemplo')", cn);
      cmd.Parameters.AddWithValue(cartao);
      await cmd.ExecuteNonQueryAsync(ct);
      return cn.ProcessID;
    }, default);
    Assert.Equal(0L, await semContexto.ExecuteScalarAsync());
    await unidade.ExecutarAsync(b, async (cn, ct) =>
    {
      Assert.Equal(pid, cn.ProcessID);
      await using var leitura = new NpgsqlCommand("SELECT count(*) FROM financeiro.cartoes", cn);
      Assert.Equal(0L, await leitura.ExecuteScalarAsync(ct));
      return true;
    }, default);
    foreach (var (sql, estado) in new[]{
      ("INSERT INTO financeiro.vinculo_teste(cartao) VALUES($1)","23503"),
      ("INSERT INTO financeiro.cartoes(usuario,id,nome) VALUES($1,gen_random_uuid(),'Exemplo')","42501")})
    {
      var erro = await Assert.ThrowsAsync<PostgresException>(() => unidade.ExecutarAsync(b, async (cn, ct) =>
      {
        await using var cmd = new NpgsqlCommand(sql, cn);
        cmd.Parameters.AddWithValue(estado == "23503" ? cartao : a.Usuario);
        return await cmd.ExecuteNonQueryAsync(ct);
      }, default));
      Assert.Equal(estado, erro.SqlState);
      Assert.Equal(0L, await semContexto.ExecuteScalarAsync());
    }
  }
}
