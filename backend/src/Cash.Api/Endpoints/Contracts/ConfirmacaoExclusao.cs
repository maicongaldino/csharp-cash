using System.Text.Json.Serialization;

namespace Cash.Api.Endpoints.Contracts;

/// <summary>
/// Código de verificação enviado por e-mail para confirmar a exclusão definitiva da conta.
/// </summary>
/// <param name="Codigo">Código numérico de 6 a 10 dígitos enviado ao e-mail cadastrado.</param>
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record ConfirmacaoExclusao(string? Codigo);
