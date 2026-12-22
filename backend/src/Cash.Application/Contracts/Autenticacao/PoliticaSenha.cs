using System.Text;

namespace Cash.Application.Contracts.Autenticacao;

/// <summary>Critérios para novas senhas, sem truncamento ou normalização.</summary>
public static class PoliticaSenha
{
    /// <summary>Exige ao menos 15 caracteres e respeita o limite em bytes do provedor.</summary>
    public static bool Aceita(string? senha) =>
        !string.IsNullOrWhiteSpace(senha) && senha.Length <= 72
        && senha.EnumerateRunes().Count() >= 15 && Encoding.UTF8.GetByteCount(senha) <= 72;
}
