using Cash.Application.Contratos.Autenticacao;
using Cash.Infrastructure.Persistencia;
using Cash.IntegrationTests.Fixtures;
using Npgsql;
using Xunit;

namespace Cash.IntegrationTests.Persistencia;

/// <summary>
/// Verifica atomicidade, ordenação concorrente, preservação em rollback e isolamento RLS das revisões por conta.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class RevisoesContaTests(BancoDeTestesFixture banco)
{
    [Fact]
    public async Task RevisaoDaConta_DeveSerializarConcorrenciaPreservarRollbackEIsolarPorUsuarioAsync()
    {
        var usuarioA = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var usuarioB = new Identidade(Guid.NewGuid(), Guid.NewGuid());

        await using var fonteReplica = banco.CriarNovaFonteApp();
        using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(15));

        var primeira = new TransacaoDoUsuario(banco.App);
        var segunda = new TransacaoDoUsuario(fonteReplica);
        var barreira = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var participantes = 0;

        Task<long> DisputarRevisaoAsync(TransacaoDoUsuario unidade) =>
            unidade.ExecutarAsync(
                usuarioA,
                async (conexao, cancellationToken) =>
                {
                    if (Interlocked.Increment(ref participantes) == 2)
                    {
                        barreira.SetResult();
                    }

                    await barreira.Task.WaitAsync(cancellationToken);
                    return await RevisaoDaConta.AvancarAsync(conexao, cancellationToken);
                },
                limite.Token);

        var revisoesConcorrentes = await Task.WhenAll(DisputarRevisaoAsync(primeira), DisputarRevisaoAsync(segunda));
        Assert.Equal(new long[] { 1, 2 }, revisoesConcorrentes.Order());
        Assert.Equal(1L, await primeira.ExecutarAsync(usuarioB, RevisaoDaConta.AvancarAsync, limite.Token));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            primeira.ExecutarAsync<long>(
                usuarioA,
                async (conexao, cancellationToken) =>
                {
                    Assert.Equal(3L, await RevisaoDaConta.AvancarAsync(conexao, cancellationToken));
                    throw new InvalidOperationException("Falha simulada antes do commit.");
                },
                limite.Token));

        Assert.Equal(3L, await segunda.ExecutarAsync(usuarioA, RevisaoDaConta.AvancarAsync, limite.Token));

        await using var semContexto = banco.App.CreateCommand("SELECT count(*) FROM financeiro.revisoes");
        Assert.Equal(0L, await semContexto.ExecuteScalarAsync(limite.Token));

        var visiveisUsuarioB = await primeira.ExecutarAsync(
            usuarioB,
            async (conexao, cancellationToken) =>
            {
                await using var consulta = new NpgsqlCommand("SELECT count(*) FROM financeiro.revisoes", conexao);
                return await consulta.ExecuteScalarAsync(cancellationToken);
            },
            limite.Token);
        Assert.Equal(1L, visiveisUsuarioB);
    }
}
