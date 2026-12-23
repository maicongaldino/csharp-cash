using Cash.Domain.Entities;
using Cash.Domain.Exceptions;
using Cash.Domain.Rules;
using Cash.Domain.ValueObjects;
using Xunit;

namespace Cash.UnitTests;

/// <summary>
/// Testa as regras de data civil, descrição em runas Unicode e invariantes de validação de <see cref="Lancamento"/>.
/// </summary>
public sealed class LancamentoTests
{
    private sealed class RelogioFixo(DateTimeOffset instanteUtc) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => instanteUtc;
    }

    [Fact]
    public void Hoje_DeveConverterDataCivilParaFusoDeSaoPaulo()
    {
        var relogio = new RelogioFixo(new DateTimeOffset(2026, 3, 1, 2, 59, 59, TimeSpan.Zero));

        var dataCivil = Lancamento.Hoje(relogio);

        Assert.Equal(new DateOnly(2026, 2, 28), dataCivil);
    }

    [Fact]
    public void Validar_ComDescricaoNoLimiteDe200RunasUnicode_DevePermitirCadastroEPagamento()
    {
        var descricao = string.Concat(Enumerable.Repeat("🧾", 200));
        var lancamento = new Lancamento(
            Guid.NewGuid(),
            Lancamento.TipoDespesa,
            descricao,
            "Geral",
            1,
            new DateOnly(2026, 1, 1),
            Lancamento.MeioPix,
            Cartao: null,
            Fixo: Guid.NewGuid(),
            Competencia: new DateOnly(2026, 1, 1));

        RegrasDeCadastro.ValidarNome(descricao, 200);
        lancamento.Validar(totalAcumuladoCentavos: 0);
    }

    [Fact]
    public void Validar_QuandoSomaAtingeOuUltrapassaTetoMonetario_DevePermitirAteOLimiteERejeitarAcima()
    {
        var lancamento = CriarLancamentoValido();

        lancamento.Validar(Dinheiro.LimiteCentavos - 1);

        Assert.Throws<RegraInvalidaException>(() => lancamento.Validar(Dinheiro.LimiteCentavos));
    }

    [Fact]
    public void Validar_QuandoCamposObrigatoriosOuVinculosSaoInvalidos_DeveLancarRegraInvalida()
    {
        var valido = CriarLancamentoValido();
        Lancamento[] invalidos =
        [
            valido with { Centavos = 0 },
            valido with { Centavos = -1 },
            valido with { Centavos = long.MaxValue },
            valido with { Meio = Lancamento.MeioCartao },
            valido with { Tipo = "outro" },
            valido with { Data = default },
            valido with { Fixo = Guid.NewGuid(), Competencia = valido.Data }
        ];

        foreach (var invalido in invalidos)
        {
            Assert.Throws<RegraInvalidaException>(() => invalido.Validar(totalAcumuladoCentavos: 0));
        }
    }

    private static Lancamento CriarLancamentoValido() =>
        new(
            Guid.NewGuid(),
            Lancamento.TipoReceita,
            "Teste",
            "Geral",
            1,
            new DateOnly(2026, 1, 1),
            Lancamento.MeioPix,
            Cartao: null,
            Fixo: null,
            Competencia: null);
}
