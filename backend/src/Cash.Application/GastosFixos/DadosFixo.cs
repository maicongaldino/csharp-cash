using System.Text.Json.Serialization;

namespace Cash.Application.GastosFixos;

/// <summary>Versão zero indica criação. Nas edições, informe a versão lida pelo cliente.</summary>
public sealed record DadosFixo(
  Guid Chave,
  Guid Id,
  [property: JsonRequired] long VersaoEsperada,
  string Descricao,
  string Categoria,
  int Dia,
  long Centavos,
  DateOnly Inicio,
  DateOnly? Fim = null);
