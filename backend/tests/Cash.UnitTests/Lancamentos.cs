using Cash.Domain;
using Xunit;

public class Lancamentos
{
  private sealed class Relogio : TimeProvider
  {
    public override DateTimeOffset GetUtcNow() => new(2026, 3, 1, 2, 59, 59, TimeSpan.Zero);
  }

  [Fact]
  public void DataCivilUsaSaoPaulo() =>
    Assert.Equal(new DateOnly(2026, 2, 28), Lancamento.Hoje(new Relogio()));

  [Fact]
  public void DescricaoAceitaNoCadastroTambemPermitePagamento()
  {
    var nome = string.Concat(Enumerable.Repeat("🧾", 200));
    RegrasDeCadastro.Nome(nome, 200);
    new Lancamento(Guid.NewGuid(), "despesa", nome, "Geral", 1, new(2026, 1, 1),
      "pix", null, Guid.NewGuid(), new(2026, 1, 1)).Validar(0);
  }

  [Fact]
  public void RegrasDeLancamento()
  {
    var item = new Lancamento(Guid.NewGuid(), "receita", "Teste", "Geral", 1,
      new(2026, 1, 1), "pix", null, null, null);
    item.Validar(Dinheiro.LimiteCentavos - 1);
    Assert.Throws<RegraInvalida>(() => item.Validar(Dinheiro.LimiteCentavos));
    foreach (var invalido in new[] { item with { Centavos = 0 }, item with { Centavos = -1 },
      item with { Centavos = long.MaxValue }, item with { Meio = "cartao" },
      item with { Tipo = "outro" }, item with { Data = default },
      item with { Fixo = Guid.NewGuid(), Competencia = item.Data } })
      Assert.Throws<RegraInvalida>(() => invalido.Validar(0));
  }
}
