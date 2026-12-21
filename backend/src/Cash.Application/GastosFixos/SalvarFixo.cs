using Cash.Domain;

namespace Cash.Application.GastosFixos;

public sealed class SalvarFixo(IEscritaFixo registros)
{
  /// <summary>Valida e salva a recorrência e as condições da competência na mesma operação.</summary>
  public Task<Recibo> ExecutarAsync(Identidade pessoa, DadosFixo dados, CancellationToken ct)
  {
    RegrasDeCadastro.Validar(dados.Id, dados.VersaoEsperada);
    RegrasDeCadastro.Nome(dados.Descricao, 200);
    RegrasDeCadastro.Categoria(dados.Categoria);
    if (dados.Dia is < 1 or > 31 || dados.Inicio == default || dados.Inicio.Day != 1 ||
        dados.Fim is { Day: not 1 } || dados.Fim < dados.Inicio ||
        dados.Centavos is <= 0 or > Dinheiro.LimiteCentavos) throw new RegraInvalida();
    return registros.SalvarAsync(pessoa, dados, ct);
  }
}
