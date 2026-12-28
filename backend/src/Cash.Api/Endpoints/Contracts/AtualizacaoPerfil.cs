using System.Text.Json.Serialization;

namespace Cash.Api.Endpoints.Contracts;

/// <summary>
/// Dados para atualização do nome/apelido, upload ou remoção da foto de perfil da conta do usuário.
/// </summary>
/// <param name="Nome">Nome ou apelido opcional (2 a 60 caracteres quando preenchido; vazio limpa o valor).</param>
/// <param name="FotoUrl">Foto de perfil opcional em Data URI (WebP, PNG ou JPEG até 32 KB) ou URL confiável.</param>
/// <param name="RemoverFoto">Quando verdadeiro, remove a foto de perfil e bloqueia reimportação automática futura.</param>
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record AtualizacaoPerfil(string? Nome = null, string? FotoUrl = null, bool RemoverFoto = false);
