using System.Text.Json.Serialization;

namespace Cash.Application.Transacoes.UseCases.Registrar;

/// <summary>
/// Comando de criação de lançamento avulso em centavos com chave e identificador estáveis para reenvio idempotente.
/// </summary>
public sealed record NovaTransacao(
    Guid Chave,
    Guid Id,
    [property: JsonRequired] long VersaoEsperada,
    string Tipo,
    string Descricao,
    string Categoria,
    long Centavos,
    string Meio,
    DateOnly? Data = null,
    Guid? Cartao = null);
