using Cash.Domain;

namespace Cash.Application.Transacoes;

public sealed record NovaTransacao(Guid Chave, Guid Id, long VersaoEsperada, string Tipo,
  string Descricao, string Categoria, long Centavos, DateOnly? Data, string Meio, Guid? Cartao);

public sealed class Registrar(IRegistro registro, TimeProvider relogio)
{
  public Task<Recibo> ExecutarAsync(Identidade pessoa, NovaTransacao entrada, CancellationToken ct) =>
    registro.ExecutarAsync(pessoa, entrada.Chave, entrada, (_, _) =>
    {
      if (entrada.VersaoEsperada != 0) throw new VersaoDivergente();
      return Task.FromResult(new Lancamento(entrada.Id, entrada.Tipo, entrada.Descricao,
        entrada.Categoria, entrada.Centavos, entrada.Data ?? Lancamento.Hoje(relogio),
        entrada.Meio, entrada.Cartao, null, null));
    }, ct);
}
