namespace Cash.Application.Contracts.Autenticacao;

/// <summary>
/// Vincula a sessão autenticada ao usuário que delimita o isolamento dos dados financeiros.
/// </summary>
/// <param name="Usuario">Identificador único do usuário proprietário da conta.</param>
/// <param name="Sessao">Identificador único da sessão autenticada.</param>
public sealed record Identidade(Guid Usuario, Guid Sessao)
{
    /// <summary>
    /// Valida e cria uma identidade a partir das claims textuais <c>sub</c> e <c>session_id</c> no formato UUID hífen-separado.
    /// </summary>
    /// <param name="sub">Valor textual da claim <c>sub</c>.</param>
    /// <param name="sessao">Valor textual da claim <c>session_id</c>.</param>
    /// <returns>Identidade normalizada, ou <see langword="null"/> se algum identificador for ausente, malformado ou vazio.</returns>
    public static Identidade? Criar(string? sub, string? sessao)
    {
        var usuarioValido = Guid.TryParseExact(sub, "D", out var usuario) && usuario != Guid.Empty;
        var sessaoValida = Guid.TryParseExact(sessao, "D", out var sessaoId) && sessaoId != Guid.Empty;

        return usuarioValido && sessaoValida
            ? new Identidade(usuario, sessaoId)
            : null;
    }
}
