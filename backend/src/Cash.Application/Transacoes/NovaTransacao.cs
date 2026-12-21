using Cash.Domain;

namespace Cash.Application.Transacoes;

/// <summary>Lançamento avulso em centavos com identificadores estáveis para reenvio.</summary>
public sealed record NovaTransacao(Guid Chave, Guid Id,
  [property: System.Text.Json.Serialization.JsonRequired] long VersaoEsperada, string Tipo,
  string Descricao, string Categoria, long Centavos, string Meio, DateOnly? Data = null, Guid? Cartao = null);
