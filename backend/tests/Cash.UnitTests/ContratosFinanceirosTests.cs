using System.Globalization;
using System.Text.Json;
using Cash.Domain.Entities;
using Cash.Domain.ValueObjects;
using Xunit;

namespace Cash.UnitTests;

/// <summary>
/// Garante que as regras monetárias e financeiras do domínio C# produzem resultados idênticos aos contratos compartilhados com o Angular.
/// </summary>
public sealed class ContratosFinanceirosTests
{
    [Fact]
    public void Centavos_DeveCorresponderAsEntradasDoContratoCompartilhado()
    {
        using var documento = CarregarContrato();

        foreach (var item in documento.RootElement.GetProperty("valores").EnumerateArray())
        {
            var esperado = item.GetProperty("centavos").GetInt64();
            var reais = item.GetProperty("reais").GetDecimal();

            Assert.Equal(esperado, Dinheiro.Centavos(reais));
        }
    }

    [Fact]
    public void Somar_DeveRespeitarTotaisETetoDoContratoCompartilhado()
    {
        using var documento = CarregarContrato();

        foreach (var caso in documento.RootElement.GetProperty("totais").EnumerateArray())
        {
            var parcelas = caso.GetProperty("parcelas").Deserialize<long[]>()!;
            var totalEsperado = caso.GetProperty("total").Deserialize<long?>();

            if (totalEsperado is null)
            {
                Assert.Throws<ArgumentOutOfRangeException>(() => Dinheiro.Somar(parcelas));
            }
            else
            {
                Assert.Equal(totalEsperado.Value, Dinheiro.Somar(parcelas));
            }
        }
    }

    [Fact]
    public void Recorrencia_DeveCalcularVencimentoEValorConformeContratoCompartilhado()
    {
        using var documento = CarregarContrato();
        var dados = documento.RootElement;
        var recorrenciaJson = dados.GetProperty("recorrencia");

        var vigencias = recorrenciaJson
            .GetProperty("historico")
            .EnumerateArray()
            .Append(recorrenciaJson)
            .Select(versao => new Vigencia(
                ConverterMes(versao.GetProperty("vigenteDesde").GetString()!),
                versao.TryGetProperty("vigenteAte", out var fim) ? ConverterMes(fim.GetString()!) : null,
                Dinheiro.Centavos(versao.GetProperty("valor").GetDecimal())))
            .ToArray();

        var fixo = new Recorrencia(recorrenciaJson.GetProperty("diaVencimento").GetInt32(), vigencias);

        foreach (var mesJson in dados.GetProperty("meses").EnumerateArray())
        {
            var competencia = ConverterMes(mesJson.GetProperty("competencia").GetString()!);
            var vencimentoEsperado = mesJson.GetProperty("vencimento").GetString();
            var valorEsperado = Dinheiro.Centavos(mesJson.GetProperty("valor").GetDecimal());

            Assert.Equal(vencimentoEsperado, fixo.Vencimento(competencia).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
            Assert.Equal(valorEsperado, fixo.Valor(competencia));
        }
    }

    [Fact]
    public void Competencia_DeveResolverMesDoPagamentoConformeContratoCompartilhado()
    {
        using var documento = CarregarContrato();

        foreach (var pagamento in documento.RootElement.GetProperty("pagamentos").EnumerateArray())
        {
            var esperado = ConverterMes(pagamento.GetProperty("esperado").GetString()!);
            var data = DateOnly.ParseExact(pagamento.GetProperty("data").GetString()!, "yyyy-MM-dd", CultureInfo.InvariantCulture);
            var competenciaInformada = pagamento.TryGetProperty("competenciaFixo", out var competencia)
                ? ConverterMes(competencia.GetString()!)
                : (DateOnly?)null;

            Assert.Equal(esperado, Recorrencia.Competencia(data, competenciaInformada));
        }
    }

    [Fact]
    public void Cartao_DeveControlarDisponibilidadeParaNovosVinculosConformeContratoCompartilhado()
    {
        using var documento = CarregarContrato();

        foreach (var cartao in documento.RootElement.GetProperty("cartoes").EnumerateArray())
        {
            var disponivelEsperado = cartao.GetProperty("disponivel").GetBoolean();
            var arquivado = cartao.GetProperty("arquivado").GetBoolean();

            Assert.Equal(disponivelEsperado, new Cartao(arquivado).AceitaNovoVinculo);
        }
    }

    [Fact]
    public void MesesParaObjetivo_DeveCorresponderAoContratoCompartilhado()
    {
        using var documento = CarregarContrato();

        foreach (var objetivo in documento.RootElement.GetProperty("objetivos").EnumerateArray())
        {
            var mesesEsperados = objetivo.GetProperty("meses").GetInt32();
            var renda = Dinheiro.Centavos(objetivo.GetProperty("renda").GetDecimal());
            var meta = Dinheiro.Centavos(objetivo.GetProperty("objetivo").GetDecimal());
            var saldo = Dinheiro.Centavos(objetivo.GetProperty("saldo").GetDecimal());
            var percentual = objetivo.GetProperty("percentual").GetDecimal();

            Assert.Equal(mesesEsperados, Dinheiro.MesesParaObjetivo(renda, meta, saldo, percentual));
        }
    }

    private static JsonDocument CarregarContrato()
    {
        var caminho = Path.GetFullPath("../../../../../../tests/contratos/financeiro.json", AppContext.BaseDirectory);
        return JsonDocument.Parse(File.ReadAllText(caminho));
    }

    private static DateOnly ConverterMes(string competencia) =>
        DateOnly.ParseExact(competencia + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture);
}
