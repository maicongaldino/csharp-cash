using Cash.Domain;

namespace Cash.Application.Cartoes;

public sealed class SalvarCartao(IEscritaCartao registros)
{
  /// <summary>Valida e salva o cartão e seu limite, preservando vínculos ao arquivar.</summary>
  public Task<Recibo> ExecutarAsync(Identidade pessoa, DadosCartao dados, CancellationToken ct)
  {
    RegrasDeCadastro.Validar(dados.Id, dados.VersaoEsperada);
    RegrasDeCadastro.Nome(dados.Nome, 100);
    if (dados.LimiteCentavos is < 0 or > Dinheiro.LimiteCentavos) throw new RegraInvalida();
    return registros.SalvarAsync(pessoa, dados, ct);
  }
}
