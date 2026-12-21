using Cash.Application.Cartoes.UseCases.Salvar;
using Cash.Application.Contratos.Autenticacao;
using Cash.Application.Contratos.Exceptions;
using Cash.Application.Contratos.Operacoes;
using Cash.Application.GastosFixos.UseCases.Pagar;
using Cash.Application.Transacoes.UseCases.Registrar;
using Cash.Domain.Entities;
using Cash.Domain.Exceptions;
using Cash.Domain.ValueObjects;
using Cash.Infrastructure.Data;
using Cash.Infrastructure.Repositories;
using Cash.IntegrationTests.TestHelpers;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;

namespace Cash.IntegrationTests.Persistencia;

/// <summary>
/// Testa idempotência concorrente, conflitos de pagamento de fixos, rollback transacional completo,
/// concorrência otimista em cartões e privilégios mínimos da role de aplicação.
/// </summary>
[Collection(ColecaoPostgres.Nome)]
public sealed class RegistrosFinanceirosTests(BancoDeTestesFixture banco)
{
    [Fact]
    public async Task Transacoes_DeveGarantirIdempotenciaConcorrenteConflitoDeConteudoECartaoArquivadoAsync()
    {
        var usuarioA = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var usuarioB = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var cartaoArquivado = Guid.NewGuid();

        await using (var contexto = banco.CriarContextoAdmin())
        {
            await contexto.Database.ExecuteSqlAsync(
                $"INSERT INTO financeiro.cartoes (usuario, id, nome, arquivado) VALUES ({usuarioA.Usuario}, {cartaoArquivado}, 'Teste', true)");
        }

        await using var fonteConcorrente = banco.CriarNovaFonteApp();
        var registrarA = new RegistrarTransacaoHandler(new LancamentoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(banco.App))), TimeProvider.System);
        var registrarConcorrente = new RegistrarTransacaoHandler(new LancamentoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(fonteConcorrente))), TimeProvider.System);

        var entrada = new NovaTransacao(
            Guid.NewGuid(),
            Guid.NewGuid(),
            VersaoEsperada: 0,
            Lancamento.TipoReceita,
            "Teste",
            "Geral",
            10,
            Lancamento.MeioPix);

        var respostas = await Task.WhenAll(
            registrarA.ExecutarAsync(usuarioA, entrada, default),
            registrarConcorrente.ExecutarAsync(usuarioA, entrada, default));

        Assert.Equal(new Recibo(entrada.Id, 1, 1), respostas[0]);
        Assert.Equal(respostas[0], respostas[1]);

        await Assert.ThrowsAsync<ConflitoFinanceiroException>(() =>
            registrarA.ExecutarAsync(usuarioA, entrada with {
                Centavos = 11
            }, default));

        var despesa = entrada with {
            Tipo = Lancamento.TipoDespesa,
            Chave = Guid.NewGuid(),
            Id = Guid.NewGuid()
        };
        foreach (var pessoa in new[] { usuarioA, usuarioB })
        {
            await Assert.ThrowsAsync<RegraInvalidaException>(() =>
                registrarA.ExecutarAsync(pessoa, despesa with {
                    Meio = Lancamento.MeioCartao,
                    Cartao = cartaoArquivado
                }, default));
        }

        var reciboUsuarioB = await registrarA.ExecutarAsync(usuarioB, entrada with {
            Tipo = Lancamento.TipoDespesa
        }, default);
        Assert.Equal(1, reciboUsuarioB.Revisao);
    }

    [Fact]
    public async Task PagamentoDeFixo_DeveImpedirDuplicidadeConcorrenteEValidarVersaoEVigenciaAsync()
    {
        var usuarioA = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var usuarioB = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var fixoId = Guid.NewGuid();

        await using (var contexto = banco.CriarContextoAdmin())
        {
            await contexto.Database.ExecuteSqlAsync($"""
                INSERT INTO financeiro.fixos VALUES ({usuarioA.Usuario}, {fixoId}, 2, 31, '2026-02-01');
                INSERT INTO financeiro.condicoes VALUES
                    ({usuarioA.Usuario}, {fixoId}, '2026-01-01', 'Teste', 'Casa', 100),
                    ({usuarioA.Usuario}, {fixoId}, '2026-02-01', 'Teste', 'Casa', 250);
                """);
        }

        await using var fonteConcorrente = banco.CriarNovaFonteApp();
        var registroA = new LancamentoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(banco.App)));
        var registroConcorrente = new LancamentoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(fonteConcorrente)));

        var pagarA = new RegistrarPagamentoHandler(registroA, TimeProvider.System);
        var pagarConcorrente = new RegistrarPagamentoHandler(registroConcorrente, TimeProvider.System);
        var parcela = new Pagamento(
            Guid.NewGuid(),
            Guid.NewGuid(),
            fixoId,
            VersaoEsperada: 2,
            new DateOnly(2026, 2, 1),
            Lancamento.MeioDinheiro,
            Data: new DateOnly(2026, 3, 3));

        await Assert.ThrowsAsync<RegraInvalidaException>(() => pagarA.ExecutarAsync(usuarioB, parcela, default));
        await Assert.ThrowsAsync<VersaoDivergenteException>(() => pagarA.ExecutarAsync(usuarioA, parcela with { VersaoEsperada = 1 }, default));
        await Assert.ThrowsAsync<RegraInvalidaException>(() => pagarA.ExecutarAsync(usuarioA, parcela with { Competencia = new DateOnly(2026, 3, 1) }, default));

        var tentativas = new[]
        {
            pagarA.ExecutarAsync(usuarioA, parcela, default),
            pagarConcorrente.ExecutarAsync(usuarioA, parcela with { Id = Guid.NewGuid(), Chave = Guid.NewGuid() }, default)
        };

        await Assert.ThrowsAsync<ConflitoFinanceiroException>(() => Task.WhenAll(tentativas));
        var bemSucedida = Assert.Single(tentativas, tarefa => tarefa.IsCompletedSuccessfully);
        Assert.Equal(1, (await bemSucedida).Revisao);
    }

    [Fact]
    public async Task ConfirmacaoFinanceira_QuandoOutboxFalha_DeveReverterTransacaoInteiraAtomicamenteAsync()
    {
        var usuario = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        var registro = new LancamentoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(banco.App)));
        var registrar = new RegistrarTransacaoHandler(registro, TimeProvider.System);

        var primeira = new NovaTransacao(
            Guid.NewGuid(),
            Guid.NewGuid(),
            VersaoEsperada: 0,
            Lancamento.TipoReceita,
            "Teste",
            "Geral",
            10,
            Lancamento.MeioPix);
        Assert.Equal(1, (await registrar.ExecutarAsync(usuario, primeira, default)).Revisao);

        var segunda = primeira with {
            Chave = Guid.NewGuid(),
            Id = Guid.NewGuid(),
            Centavos = 250
        };
        Assert.Equal(2, (await registrar.ExecutarAsync(usuario, segunda, default)).Revisao);

        await using var contexto = banco.CriarContextoAdmin();
        await contexto.Database.ExecuteSqlAsync($"""
            INSERT INTO financeiro.outbox (usuario, geracao, revisao)
            SELECT usuario, geracao, 3
            FROM financeiro.revisoes
            WHERE usuario = {usuario.Usuario}
            """);

        var terceira = primeira with {
            Tipo = Lancamento.TipoDespesa,
            Chave = Guid.NewGuid(),
            Id = Guid.NewGuid()
        };
        var erro = await Assert.ThrowsAsync<PostgresException>(() => registrar.ExecutarAsync(usuario, terceira, default));
        Assert.Equal(PostgresErrorCodes.UniqueViolation, erro.SqlState);

        await contexto.Database.ExecuteSqlAsync(
            $"DELETE FROM financeiro.outbox WHERE usuario = {usuario.Usuario} AND revisao = 3");

        await new TransacaoDoUsuario(banco.App).ExecutarAsync(
            usuario,
            async (conexao, cancellationToken) =>
            {
                await using var comando = new NpgsqlCommand("""
                    SELECT revisao = 2
                      AND (SELECT count(*) FROM financeiro.transacoes) = 2
                      AND (SELECT sum(centavos) FROM financeiro.transacoes) = 260
                      AND (SELECT count(*) FROM financeiro.recibos) = 2
                      AND (SELECT count(*) FROM financeiro.outbox) = 2
                    FROM financeiro.revisoes
                    """, conexao);
                Assert.Equal(true, await comando.ExecuteScalarAsync(cancellationToken));
                return true;
            },
            default);

        Assert.Equal(3, (await registrar.ExecutarAsync(usuario, terceira, default)).Revisao);
    }

    [Fact]
    public async Task Cartoes_DeveRejeitarEdicaoConcorrenteEExcessoDeTetoDeLimitesAsync()
    {
        var usuario = new Identidade(Guid.NewGuid(), Guid.NewGuid());
        await using var fonteConcorrente = banco.CriarNovaFonteApp();

        var cartoesA = new CartaoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(banco.App)));
        var cartoesConcorrente = new CartaoRepository(new ConfirmacaoFinanceira(new TransacaoDoUsuario(fonteConcorrente)));

        var novo = new DadosCartao(Guid.NewGuid(), Guid.NewGuid(), VersaoEsperada: 0, "Teste", Arquivado: false, LimiteCentavos: 1);
        await cartoesA.SalvarAsync(usuario, novo, default);

        var edicao = novo with {
            Chave = Guid.NewGuid(),
            VersaoEsperada = 1
        };
        var edicoes = new[]
        {
            cartoesA.SalvarAsync(usuario, edicao, default),
            cartoesConcorrente.SalvarAsync(usuario, edicao with { Chave = Guid.NewGuid(), Arquivado = true }, default)
        };

        await Assert.ThrowsAsync<VersaoDivergenteException>(() => Task.WhenAll(edicoes));
        var concluida = Assert.Single(edicoes, tarefa => tarefa.IsCompletedSuccessfully);
        Assert.Equal(2, (await concluida).Versao);

        await Assert.ThrowsAsync<RegraInvalidaException>(() =>
            cartoesA.SalvarAsync(
                usuario,
                novo with {
                    Id = Guid.NewGuid(),
                    Chave = Guid.NewGuid(),
                    LimiteCentavos = Dinheiro.LimiteCentavos
                },
                default));
    }

    [Fact]
    public async Task RoleDeAplicacao_DeveManterPrivilegiosMinimosESemVisibilidadeSemContextoRlsAsync()
    {
        await using var comando = banco.App.CreateCommand("""
            SELECT NOT has_table_privilege(current_user, 'financeiro.outbox', 'UPDATE')
              AND NOT has_table_privilege(current_user, 'financeiro.outbox', 'DELETE')
              AND NOT has_column_privilege(current_user, 'financeiro.outbox', 'usuario', 'INSERT')
              AND NOT EXISTS (SELECT FROM financeiro.outbox)
              AND NOT EXISTS (SELECT FROM financeiro.recibos)
              AND NOT EXISTS (SELECT FROM financeiro.transacoes)
            """);

        Assert.Equal(true, await comando.ExecuteScalarAsync());
    }
}
