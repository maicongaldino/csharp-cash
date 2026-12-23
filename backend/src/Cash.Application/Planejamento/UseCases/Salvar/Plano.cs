using System.Text.Json.Serialization;

namespace Cash.Application.Planejamento.UseCases.Salvar;

/// <summary>
/// Comando para criação ou atualização do planejamento da conta. Versão zero indica criação; em edições, informe a versão lida pelo cliente.
/// </summary>
public sealed record Plano(
    Guid Chave,
    Guid Id,
    [property: JsonRequired] long VersaoEsperada,
    [property: JsonRequired] long RendaCentavos,
    [property: JsonRequired] long GuardadoCentavos,
    [property: JsonRequired] long ObjetivoCentavos,
    [property: JsonRequired] decimal Percentual,
    string NomeObjetivo);
