using Cash.Domain.Exceptions;
using Cash.Domain.Rules;
using Cash.Domain.ValueObjects;

namespace Cash.Domain.Entities;

/// <summary>
/// Movimento financeiro avulso ou pagamento vinculado a uma competência de gasto fixo.
/// </summary>
public sealed record Lancamento(
    Guid Id,
    string Tipo,
    string Descricao,
    string Categoria,
    long Centavos,
    DateOnly Data,
    string Meio,
    Guid? Cartao,
    Guid? Fixo,
    DateOnly? Competencia)
{
    /// <summary>Identificador canônico de lançamentos de entrada.</summary>
    public const string TipoReceita = "receita";

    /// <summary>Identificador canônico de lançamentos de saída.</summary>
    public const string TipoDespesa = "despesa";

    /// <summary>Identificador canônico de pagamento via PIX.</summary>
    public const string MeioPix = "pix";

    /// <summary>Identificador canônico de pagamento em dinheiro.</summary>
    public const string MeioDinheiro = "dinheiro";

    /// <summary>Identificador canônico de pagamento com cartão.</summary>
    public const string MeioCartao = "cartao";

    private const int LimiteDescricao = 200;
    private static readonly TimeZoneInfo FusoFinanceiro = TimeZoneInfo.FindSystemTimeZoneById("America/Sao_Paulo");

    /// <summary>
    /// Obtém a data civil corrente no fuso horário financeiro padrão do produto (America/Sao_Paulo).
    /// </summary>
    /// <param name="relogio">Provedor de tempo em UTC.</param>
    /// <returns>Data civil correspondente em São Paulo.</returns>
    public static DateOnly Hoje(TimeProvider relogio)
    {
        var horarioLocal = TimeZoneInfo.ConvertTime(relogio.GetUtcNow(), FusoFinanceiro);
        return DateOnly.FromDateTime(horarioLocal.DateTime);
    }

    /// <summary>
    /// Valida todas as invariantes do lançamento considerando o total já acumulado na conta.
    /// </summary>
    /// <param name="totalAcumuladoCentavos">Soma atual em centavos dos lançamentos existentes na conta.</param>
    /// <exception cref="RegraInvalidaException">Quando qualquer regra de identificação, valor, data, meio ou vínculo é violada.</exception>
    public void Validar(long totalAcumuladoCentavos)
    {
        RegrasDeCadastro.ValidarCategoria(Categoria);
        RegrasDeCadastro.ValidarNome(Descricao, LimiteDescricao);

        ValidarIdentificacaoETipo();
        ValidarValorETeto(totalAcumuladoCentavos);
        ValidarData();
        ValidarMeioDePagamento();
        ValidarVinculoComGastoFixo();
    }

    private void ValidarIdentificacaoETipo()
    {
        if (Id == Guid.Empty)
        {
            throw new RegraInvalidaException("O identificador do lançamento é obrigatório.");
        }

        if (Tipo is not (TipoReceita or TipoDespesa))
        {
            throw new RegraInvalidaException("O tipo do lançamento deve ser receita ou despesa.");
        }
    }

    private void ValidarValorETeto(long totalAcumuladoCentavos)
    {
        if (Centavos is <= 0 or > Dinheiro.LimiteCentavos)
        {
            throw new RegraInvalidaException("O valor do lançamento está fora do intervalo permitido.");
        }

        if (totalAcumuladoCentavos > Dinheiro.LimiteCentavos - Centavos)
        {
            throw new RegraInvalidaException("O lançamento excede o limite monetário acumulado da conta.");
        }
    }

    private void ValidarData()
    {
        if (Data == default || Data == DateOnly.MaxValue)
        {
            throw new RegraInvalidaException("A data do lançamento é inválida.");
        }
    }

    private void ValidarMeioDePagamento()
    {
        if (Meio is not (MeioPix or MeioDinheiro or MeioCartao))
        {
            throw new RegraInvalidaException("O meio de pagamento informado não é suportado.");
        }

        var usaCartao = Meio == MeioCartao;
        if (usaCartao != Cartao.HasValue || Cartao == Guid.Empty)
        {
            throw new RegraInvalidaException("O cartão deve ser informado exatamente quando o meio de pagamento for cartão.");
        }
    }

    private void ValidarVinculoComGastoFixo()
    {
        if (Fixo.HasValue != Competencia.HasValue || Fixo == Guid.Empty)
        {
            throw new RegraInvalidaException("O vínculo com gasto fixo exige identificador e competência válidos.");
        }

        if (!Fixo.HasValue)
        {
            return;
        }

        var competencia = Competencia!.Value;
        if (Tipo != TipoDespesa || competencia.Day != 1 || competencia == DateOnly.MinValue)
        {
            throw new RegraInvalidaException("Pagamentos de gasto fixo devem ser despesas com competência no primeiro dia do mês.");
        }
    }
}
