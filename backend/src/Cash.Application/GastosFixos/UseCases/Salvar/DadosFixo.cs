using System.Text.Json.Serialization;

namespace Cash.Application.GastosFixos.UseCases.Salvar;

/// <summary>
/// Comando para criação ou atualização de gasto fixo e sua condição a partir da competência informada.
/// Versão zero indica criação; em edições, informe a versão lida pelo cliente.
/// </summary>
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
