using System.Text.Json.Serialization;

namespace Cash.Application.Cartoes;

/// <summary>Versão zero indica criação. Nas edições, informe a versão lida pelo cliente.</summary>
public sealed record DadosCartao(
  Guid Chave,
  Guid Id,
  [property: JsonRequired] long VersaoEsperada,
  string Nome,
  [property: JsonRequired] bool Arquivado,
  long? LimiteCentavos = null);
