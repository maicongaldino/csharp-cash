using Cash.Domain;

namespace Cash.Application.GastosFixos;

public sealed record Pagamento(Guid Chave, Guid Id, Guid Fixo, long VersaoEsperada,
  DateOnly Competencia, string Meio, DateOnly? Data = null, Guid? Cartao = null);

public sealed class RegistrarPagamento(IRegistro registro, TimeProvider relogio)
{
  public Task<Recibo> ExecutarAsync(Identidade pessoa, Pagamento entrada, CancellationToken ct) =>
    registro.ExecutarAsync(pessoa, entrada.Chave, entrada, async (consulta, token) =>
    {
      var mes = entrada.Competencia;
      if (mes.Day != 1 || mes == default) throw new RegraInvalida();
      var condicao = await consulta.BuscarAsync(entrada.Fixo, mes, token) ?? throw new RegraInvalida();
      if (entrada.VersaoEsperada != condicao.Versao) throw new VersaoDivergente();
      if (!condicao.Vigencia.Inclui(mes)) throw new RegraInvalida();
      return new Lancamento(entrada.Id, "despesa", condicao.Descricao, condicao.Categoria,
        condicao.Vigencia.Centavos, entrada.Data ?? Lancamento.Hoje(relogio),
        entrada.Meio, entrada.Cartao, entrada.Fixo, mes);
    }, ct);
}
