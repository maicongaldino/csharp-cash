using Cash.Domain;
using System.Text.Json.Serialization;

namespace Cash.Application;

public sealed record DadosCartao(Guid Chave, Guid Id, [property: JsonRequired] long VersaoEsperada,
  string Nome, [property: JsonRequired] bool Arquivado, long? LimiteCentavos = null);

public sealed record DadosFixo(Guid Chave, Guid Id, [property: JsonRequired] long VersaoEsperada,
  string Descricao, string Categoria, int Dia, long Centavos, DateOnly Inicio, DateOnly? Fim = null);

public sealed record Plano(Guid Chave, Guid Id, [property: JsonRequired] long VersaoEsperada,
  [property: JsonRequired] long RendaCentavos, [property: JsonRequired] long GuardadoCentavos,
  [property: JsonRequired] long ObjetivoCentavos, [property: JsonRequired] decimal Percentual, string NomeObjetivo);

public interface ICadastros
{
  Task<Recibo> SalvarAsync(Identidade pessoa, DadosCartao dados, CancellationToken ct);
  Task<Recibo> SalvarAsync(Identidade pessoa, DadosFixo dados, CancellationToken ct);
  Task<Recibo> SalvarAsync(Identidade pessoa, Plano dados, CancellationToken ct);
}

public sealed class SalvarCartao(ICadastros registros)
{
  public Task<Recibo> ExecutarAsync(Identidade pessoa, DadosCartao dados, CancellationToken ct)
  {
    Cadastro.Validar(dados.Id, dados.VersaoEsperada);
    Cadastro.Nome(dados.Nome, 100);
    if (dados.LimiteCentavos is < 0 or > Dinheiro.LimiteCentavos) throw new RegraInvalida();
    return registros.SalvarAsync(pessoa, dados, ct);
  }
}

public sealed class SalvarFixo(ICadastros registros)
{
  public Task<Recibo> ExecutarAsync(Identidade pessoa, DadosFixo dados, CancellationToken ct)
  {
    Cadastro.Validar(dados.Id, dados.VersaoEsperada);
    Cadastro.Nome(dados.Descricao, 200);
    Cadastro.Categoria(dados.Categoria);
    if (dados.Dia is < 1 or > 31 || dados.Inicio == default || dados.Inicio.Day != 1 ||
        dados.Fim is { Day: not 1 } || dados.Fim < dados.Inicio ||
        dados.Centavos is <= 0 or > Dinheiro.LimiteCentavos) throw new RegraInvalida();
    return registros.SalvarAsync(pessoa, dados, ct);
  }
}

public sealed class SalvarPlano(ICadastros registros)
{
  public Task<Recibo> ExecutarAsync(Identidade pessoa, Plano dados, CancellationToken ct)
  {
    Cadastro.Validar(dados.Id, dados.VersaoEsperada);
    Cadastro.Nome(dados.NomeObjetivo, 80, true);
    if (dados.Percentual is < 0 or > 100 || dados.RendaCentavos is < 0 or > Dinheiro.LimiteCentavos ||
        dados.GuardadoCentavos is < 0 or > Dinheiro.LimiteCentavos ||
        dados.ObjetivoCentavos is < 0 or > Dinheiro.LimiteCentavos) throw new RegraInvalida();
    return registros.SalvarAsync(pessoa, dados, ct);
  }
}
