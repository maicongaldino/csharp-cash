using Cash.Application;
using Cash.Infrastructure;
using Npgsql;
using Xunit;

internal static class Revisoes
{
  public static async Task VerificarAsync(NpgsqlDataSource fonte, string conexao, Identidade a, Identidade b)
  {
    await using var replica = NpgsqlDataSource.Create(conexao);
    using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(15));
    var primeira = new TransacaoDoUsuario(fonte);
    var segunda = new TransacaoDoUsuario(replica);
    var prontas = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    var participantes = 0;
    Task<long> DisputarAsync(TransacaoDoUsuario unidade) =>
      unidade.ExecutarAsync(a, async (cn, ct) =>
      {
        if (Interlocked.Increment(ref participantes) == 2) prontas.SetResult();
        await prontas.Task.WaitAsync(ct);
        return await RevisaoDaConta.AvancarAsync(cn, ct);
      }, limite.Token);

    var revisoes = await Task.WhenAll(DisputarAsync(primeira), DisputarAsync(segunda));
    Assert.Equal(new long[] { 1, 2 }, revisoes.Order());
    Assert.Equal(1L, await primeira.ExecutarAsync(b, RevisaoDaConta.AvancarAsync, limite.Token));

    await Assert.ThrowsAsync<InvalidOperationException>(() => primeira.ExecutarAsync<long>(a, async (cn, ct) =>
    {
      Assert.Equal(3L, await RevisaoDaConta.AvancarAsync(cn, ct));
      throw new InvalidOperationException("Falha simulada antes do commit.");
    }, limite.Token));
    Assert.Equal(3L, await segunda.ExecutarAsync(a, RevisaoDaConta.AvancarAsync, limite.Token));

    await using var semContexto = fonte.CreateCommand("SELECT count(*) FROM financeiro.revisoes");
    Assert.Equal(0L, await semContexto.ExecuteScalarAsync(limite.Token));
    var visiveis = await primeira.ExecutarAsync(b, async (cn, ct) =>
    {
      await using var consulta = new NpgsqlCommand("SELECT count(*) FROM financeiro.revisoes", cn);
      return await consulta.ExecuteScalarAsync(ct);
    }, limite.Token);
    Assert.Equal(1L, visiveis);
  }
}
