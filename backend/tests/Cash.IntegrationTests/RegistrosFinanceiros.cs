using Cash.Application.Cartoes;
using Cash.Application;
using Cash.Application.GastosFixos;
using Cash.Application.Transacoes;
using Cash.Domain;
using Cash.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;

internal static class RegistrosFinanceiros
{
  internal static async Task VerificarAsync(Banco banco, NpgsqlDataSource app, string conexao)
  {
    var a = new Identidade(Guid.NewGuid(), Guid.NewGuid());
    var b = new Identidade(Guid.NewGuid(), Guid.NewGuid());
    var fixo = Guid.NewGuid();
    var cartao = Guid.NewGuid();
    await banco.Database.ExecuteSqlAsync($"""
      INSERT INTO financeiro.fixos VALUES ({a.Usuario},{fixo},2,31,'2026-02-01');
      INSERT INTO financeiro.condicoes VALUES
        ({a.Usuario},{fixo},'2026-01-01','Teste','Casa',100),
        ({a.Usuario},{fixo},'2026-02-01','Teste','Casa',250);
      INSERT INTO financeiro.cartoes(usuario,id,nome,arquivado) VALUES ({a.Usuario},{cartao},'Teste',true);
      """);
    await using var outra = NpgsqlDataSource.Create(conexao);
    var primeira = new RegistroLancamento(new(new(app)));
    var segunda = new RegistroLancamento(new(new(outra)));
    var registrar = new Registrar(primeira, TimeProvider.System);
    var repetir = new Registrar(segunda, TimeProvider.System);
    var entrada = new NovaTransacao(Guid.NewGuid(), Guid.NewGuid(), 0, "receita", "Teste",
      "Geral", 10, "pix");
    var respostas = await Task.WhenAll(registrar.ExecutarAsync(a, entrada, default),
      repetir.ExecutarAsync(a, entrada, default));
    Assert.Equal(new Recibo(entrada.Id, 1, 1), respostas[0]);
    Assert.Equal(respostas[0], respostas[1]);
    await Assert.ThrowsAsync<Conflito>(() => registrar.ExecutarAsync(a, entrada with { Centavos = 11 }, default));
    var despesa = entrada with { Tipo = "despesa", Chave = Guid.NewGuid(), Id = Guid.NewGuid() };
    foreach (var pessoa in new[] { a, b })
      await Assert.ThrowsAsync<RegraInvalida>(() => registrar.ExecutarAsync(pessoa,
        despesa with { Meio = "cartao", Cartao = cartao }, default));
    Assert.Equal(1, (await registrar.ExecutarAsync(b, entrada with { Tipo = "despesa" }, default)).Revisao);

    var pagar = new RegistrarPagamento(primeira, TimeProvider.System);
    var concorrente = new RegistrarPagamento(segunda, TimeProvider.System);
    var parcela = new Pagamento(Guid.NewGuid(), Guid.NewGuid(), fixo, 2, new(2026, 2, 1),
      "dinheiro", new(2026, 3, 3));
    await Assert.ThrowsAsync<RegraInvalida>(() => pagar.ExecutarAsync(b, parcela, default));
    await Assert.ThrowsAsync<VersaoDivergente>(() => pagar.ExecutarAsync(a, parcela with { VersaoEsperada = 1 }, default));
    await Assert.ThrowsAsync<RegraInvalida>(() => pagar.ExecutarAsync(a, parcela with { Competencia = new(2026, 3, 1) }, default));
    var pagamentos = new[] { pagar.ExecutarAsync(a, parcela, default),
      concorrente.ExecutarAsync(a, parcela with { Id = Guid.NewGuid(), Chave = Guid.NewGuid() }, default) };
    await Assert.ThrowsAsync<Conflito>(() => Task.WhenAll(pagamentos));
    Assert.Equal(2, (await Assert.Single(pagamentos, p => p.IsCompletedSuccessfully)).Revisao);

    await banco.Database.ExecuteSqlAsync($"""
      INSERT INTO financeiro.outbox(usuario,geracao,revisao)
      SELECT usuario,geracao,3 FROM financeiro.revisoes WHERE usuario={a.Usuario}
      """);
    var erro = await Assert.ThrowsAsync<PostgresException>(() => registrar.ExecutarAsync(a, despesa, default));
    Assert.Equal(PostgresErrorCodes.UniqueViolation, erro.SqlState);
    await banco.Database.ExecuteSqlAsync($"DELETE FROM financeiro.outbox WHERE usuario={a.Usuario} AND revisao=3");
    await new TransacaoDoUsuario(app).ExecutarAsync(a, async (c, ct) =>
    {
      await using var cmd = new NpgsqlCommand("""
        SELECT revisao=2 AND (SELECT count(*) FROM financeiro.transacoes)=2
          AND (SELECT sum(centavos) FROM financeiro.transacoes)=260
          AND (SELECT count(*) FROM financeiro.recibos)=2
          AND (SELECT count(*) FROM financeiro.outbox)=2 FROM financeiro.revisoes
        """, c);
      Assert.Equal(true, await cmd.ExecuteScalarAsync(ct));
      return true;
    }, default);
    Assert.Equal(3, (await registrar.ExecutarAsync(a, despesa, default)).Revisao);
    var cartoes = new EscritaCartao(new(new(app)));
    var outrosCartoes = new EscritaCartao(new(new(outra)));
    var novo = new DadosCartao(Guid.NewGuid(), Guid.NewGuid(), 0, "Teste", false, 1);
    await cartoes.SalvarAsync(a, novo, default);
    var editar = novo with { Chave = Guid.NewGuid(), VersaoEsperada = 1 };
    var edicoes = new[] { cartoes.SalvarAsync(a, editar, default),
      outrosCartoes.SalvarAsync(a, editar with { Chave = Guid.NewGuid(), Arquivado = true }, default) };
    await Assert.ThrowsAsync<VersaoDivergente>(() => Task.WhenAll(edicoes));
    Assert.Equal(2, (await Assert.Single(edicoes, tarefa => tarefa.IsCompletedSuccessfully)).Versao);
    await Assert.ThrowsAsync<RegraInvalida>(() => cartoes.SalvarAsync(a,
      novo with { Id = Guid.NewGuid(), Chave = Guid.NewGuid(), LimiteCentavos = Dinheiro.LimiteCentavos }, default));
    await using var restricoes = app.CreateCommand("""
      SELECT NOT has_table_privilege(current_user,'financeiro.outbox','UPDATE')
        AND NOT has_table_privilege(current_user,'financeiro.outbox','DELETE')
        AND NOT has_column_privilege(current_user,'financeiro.outbox','usuario','INSERT')
        AND NOT EXISTS (SELECT FROM financeiro.outbox)
        AND NOT EXISTS (SELECT FROM financeiro.recibos)
        AND NOT EXISTS (SELECT FROM financeiro.transacoes)
      """);
    Assert.Equal(true, await restricoes.ExecuteScalarAsync());
  }
}
