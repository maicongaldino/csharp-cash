using System.Text.Json.Serialization;

namespace Cash.Application.Cartoes.UseCases.Salvar;

/// <summary>
/// Comando para criação ou atualização de cartão. Versão zero indica criação; em edições, informe a versão lida pelo cliente.
/// </summary>
public sealed record DadosCartao(
    Guid Chave,
    Guid Id,
    [property: JsonRequired] long VersaoEsperada,
    string Nome,
    [property: JsonRequired] bool Arquivado,
    long? LimiteCentavos = null);
