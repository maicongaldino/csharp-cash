using System.Text.Json.Serialization;

namespace Cash.Application.Planejamento;

/// <summary>Versão zero indica criação. Nas edições, informe a versão lida pelo cliente.</summary>
public sealed record Plano(
  Guid Chave,
  Guid Id,
  [property: JsonRequired] long VersaoEsperada,
  [property: JsonRequired] long RendaCentavos,
  [property: JsonRequired] long GuardadoCentavos,
  [property: JsonRequired] long ObjetivoCentavos,
  [property: JsonRequired] decimal Percentual,
  string NomeObjetivo);
