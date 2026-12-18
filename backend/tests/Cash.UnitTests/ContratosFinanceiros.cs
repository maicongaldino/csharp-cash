using Cash.Domain;
using System.Text.Json;
using Xunit;

public class ContratosFinanceiros
{
  private static DateOnly Mes(string valor) => DateOnly.ParseExact(valor + "-01", "yyyy-MM-dd");
  [Fact]
  public void MesmasEntradasDoFrontend()
  {
    using var documento = JsonDocument.Parse(File.ReadAllText(Path.GetFullPath(
      "../../../../../../tests/contratos/financeiro.json", AppContext.BaseDirectory)));
    var dados = documento.RootElement;
    foreach (var v in dados.GetProperty("valores").EnumerateArray())
      Assert.Equal(v.GetProperty("centavos").GetInt64(), Dinheiro.Centavos(v.GetProperty("reais").GetDecimal()));
    foreach (var t in dados.GetProperty("totais").EnumerateArray())
    {
      var parcelas = t.GetProperty("parcelas").Deserialize<long[]>()!;
      var total = t.GetProperty("total").Deserialize<long?>();
      if (total == null) Assert.Throws<ArgumentOutOfRangeException>(() => Dinheiro.Somar(parcelas));
      else Assert.Equal(total, Dinheiro.Somar(parcelas));
    }
    var r = dados.GetProperty("recorrencia");
    var versoes = r.GetProperty("historico").EnumerateArray().Append(r).Select(v => new Vigencia(
      Mes(v.GetProperty("vigenteDesde").GetString()!),
      v.TryGetProperty("vigenteAte", out var fim) ? Mes(fim.GetString()!) : null,
      Dinheiro.Centavos(v.GetProperty("valor").GetDecimal()))).ToArray();
    var fixo = new Recorrencia(r.GetProperty("diaVencimento").GetInt32(), versoes);
    foreach (var m in dados.GetProperty("meses").EnumerateArray())
    {
      var mes = Mes(m.GetProperty("competencia").GetString()!);
      Assert.Equal(m.GetProperty("vencimento").GetString(), fixo.Vencimento(mes).ToString("yyyy-MM-dd"));
      Assert.Equal(Dinheiro.Centavos(m.GetProperty("valor").GetDecimal()), fixo.Valor(mes));
    }
    foreach (var p in dados.GetProperty("pagamentos").EnumerateArray())
      Assert.Equal(Mes(p.GetProperty("esperado").GetString()!), Recorrencia.Competencia(
        DateOnly.ParseExact(p.GetProperty("data").GetString()!, "yyyy-MM-dd"),
        p.TryGetProperty("competenciaFixo", out var competencia) ? Mes(competencia.GetString()!) : null));
    foreach (var c in dados.GetProperty("cartoes").EnumerateArray())
      Assert.Equal(c.GetProperty("disponivel").GetBoolean(), new Cartao(c.GetProperty("arquivado").GetBoolean()).AceitaNovoVinculo);
    foreach (var o in dados.GetProperty("objetivos").EnumerateArray())
      Assert.Equal(o.GetProperty("meses").GetInt32(), Dinheiro.MesesParaObjetivo(
        Dinheiro.Centavos(o.GetProperty("renda").GetDecimal()), Dinheiro.Centavos(o.GetProperty("objetivo").GetDecimal()),
        Dinheiro.Centavos(o.GetProperty("saldo").GetDecimal()), o.GetProperty("percentual").GetDecimal()));
  }
}
