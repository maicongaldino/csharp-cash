using Cash.Domain.ValueObjects;

namespace Cash.Application.Contracts.Lancamentos;

/// <summary>
/// Condições comerciais e de versão da recorrência aplicáveis à competência de um pagamento.
/// </summary>
/// <param name="Versao">Versão atual do gasto fixo para validação otimista.</param>
/// <param name="Descricao">Descrição vigente na competência.</param>
/// <param name="Categoria">Categoria vigente na competência.</param>
/// <param name="Vigencia">Intervalo mensal e valor em centavos aplicáveis.</param>
public sealed record CondicaoDoFixo(long Versao, string Descricao, string Categoria, Vigencia Vigencia);
