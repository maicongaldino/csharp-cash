using Cash.Application.Contratos.Autenticacao;
using Cash.Infrastructure.Persistencia;
using Cash.IntegrationTests.Fixtures;
using Npgsql;
using Xunit;

namespace Cash.IntegrationTests.Persistencia;

/// <summary>
/// Comprova o isolamento por Row Level Security entre contas sob reutilização da mesma conexão física do pool.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class IsolamentoRlsTests(BancoDeTestesFixture banco)
{
    [Fact]
    public async Task TransacaoDoUsuario_DeveIsolarContasNoMesmoProcessoDePoolEImpedirAcessoCruzadoAsync()
    {
        var usuarioA = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var usuarioB = new Identidade(Guid.NewGuid(), Guid.NewGuid());

        await using (var fixtureTabela = banco.Admin.CreateCommand("""
            CREATE TABLE IF NOT EXISTS financeiro.vinculo_teste (
                usuario uuid DEFAULT financeiro.usuario() NOT NULL,
                cartao uuid NOT NULL,
                FOREIGN KEY (usuario, cartao) REFERENCES financeiro.cartoes (usuario, id)
            );
            GRANT INSERT ON financeiro.vinculo_teste TO cash_app;
            """))
        {
            await fixtureTabela.ExecuteNonQueryAsync();
        }

        var transacao = new TransacaoDoUsuario(banco.App);
        var cartaoId = Guid.NewGuid();

        await using var consultaSemContexto = banco.App.CreateCommand("SELECT count(*) FROM financeiro.cartoes");
        Assert.Equal(0L, await consultaSemContexto.ExecuteScalarAsync());

        var processId = await transacao.ExecutarAsync(
            usuarioA,
            async (conexao, cancellationToken) =>
            {
                await using var comando = new NpgsqlCommand(
                    "INSERT INTO financeiro.cartoes (id, nome) VALUES ($1, 'Exemplo')",
                    conexao);
                comando.Parameters.AddWithValue(cartaoId);
                await comando.ExecuteNonQueryAsync(cancellationToken);
                return conexao.ProcessID;
            },
            default);

        Assert.Equal(0L, await consultaSemContexto.ExecuteScalarAsync());

        await transacao.ExecutarAsync(
            usuarioB,
            async (conexao, cancellationToken) =>
            {
                // Pool unitário garante reutilização da mesma sessão física sem vazamento de cash.usuario.
                Assert.Equal(processId, conexao.ProcessID);
                await using var leitura = new NpgsqlCommand("SELECT count(*) FROM financeiro.cartoes", conexao);
                Assert.Equal(0L, await leitura.ExecuteScalarAsync(cancellationToken));
                return true;
            },
            default);

        (string Sql, string SqlStateEsperado, Guid Parametro)[] tentativasInvalidas =
        [
            ("INSERT INTO financeiro.vinculo_teste (cartao) VALUES ($1)", "23503", cartaoId),
            ("INSERT INTO financeiro.cartoes (usuario, id, nome) VALUES ($1, gen_random_uuid(), 'Exemplo')", "42501", usuarioA.Usuario)
        ];

        foreach (var (sql, sqlStateEsperado, parametro) in tentativasInvalidas)
        {
            var erro = await Assert.ThrowsAsync<PostgresException>(() =>
                transacao.ExecutarAsync(
                    usuarioB,
                    async (conexao, cancellationToken) =>
                    {
                        await using var comando = new NpgsqlCommand(sql, conexao);
                        comando.Parameters.AddWithValue(parametro);
                        return await comando.ExecuteNonQueryAsync(cancellationToken);
                    },
                    default));

            Assert.Equal(sqlStateEsperado, erro.SqlState);
            Assert.Equal(0L, await consultaSemContexto.ExecuteScalarAsync());
        }
    }
}
