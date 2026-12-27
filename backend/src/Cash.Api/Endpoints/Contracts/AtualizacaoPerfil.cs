using System.Text.Json.Serialization;

namespace Cash.Api.Endpoints.Contracts;

/// <summary>
/// Dados para atualização do nome ou apelido exibido na conta do usuário.
/// </summary>
/// <param name="Nome">Nome ou apelido opcional (2 a 60 caracteres quando preenchido; vazio limpa o valor).</param>
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record AtualizacaoPerfil(string? Nome);
