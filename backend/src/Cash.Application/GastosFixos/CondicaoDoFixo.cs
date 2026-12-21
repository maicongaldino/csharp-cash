using Cash.Domain;

namespace Cash.Application;

/// <summary>Condições da recorrência aplicáveis à competência do pagamento.</summary>
public sealed record CondicaoDoFixo(long Versao, string Descricao, string Categoria, Vigencia Vigencia);
