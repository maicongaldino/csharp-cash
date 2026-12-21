using Cash.Domain;

namespace Cash.Application.Planejamento;

public sealed class SalvarPlano(IEscritaPlano registros)
{
  /// <summary>Valida e salva o planejamento único da conta com valores em centavos.</summary>
  public Task<Recibo> ExecutarAsync(Identidade pessoa, Plano dados, CancellationToken ct)
  {
    RegrasDeCadastro.Validar(dados.Id, dados.VersaoEsperada);
    RegrasDeCadastro.Nome(dados.NomeObjetivo, 80, true);
    if (dados.Percentual is < 0 or > 100 || dados.RendaCentavos is < 0 or > Dinheiro.LimiteCentavos ||
        dados.GuardadoCentavos is < 0 or > Dinheiro.LimiteCentavos ||
        dados.ObjetivoCentavos is < 0 or > Dinheiro.LimiteCentavos) throw new RegraInvalida();
    return registros.SalvarAsync(pessoa, dados, ct);
  }
}
