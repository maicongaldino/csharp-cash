using System.Text;

namespace Cash.Application.Contracts.Autenticacao;

/// <summary>
/// Centraliza a sanitização e validação do nome ou apelido exibido para o usuário.
/// </summary>
public static class PoliticaNomeUsuario
{
    /// <summary>Comprimento mínimo aceito quando um nome ou apelido é informado.</summary>
    public const int TamanhoMinimo = 2;

    /// <summary>Comprimento máximo permitido para nome ou apelido.</summary>
    public const int TamanhoMaximo = 60;

    /// <summary>
    /// Valida e normaliza o nome informado pelo usuário (opcional: vazio resulta em <see langword="null"/>).
    /// </summary>
    public static bool TentarNormalizar(string? valor, out string? normalizado)
    {
        if (string.IsNullOrWhiteSpace(valor))
        {
            normalizado = null;
            return true;
        }

        var limpo = Limpar(valor);
        if (limpo.Length is < TamanhoMinimo or > TamanhoMaximo)
        {
            normalizado = null;
            return false;
        }

        normalizado = limpo;
        return true;
    }

    /// <summary>
    /// Extrai uma sugestão segura de nome a partir de metadados externos (ex.: Google OAuth), truncando no limite permitido.
    /// </summary>
    public static string? ExtrairSugestao(string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor))
        {
            return null;
        }

        var limpo = Limpar(valor);
        if (limpo.Length > TamanhoMaximo)
        {
            limpo = limpo[..TamanhoMaximo].TrimEnd();
        }

        return limpo.Length >= TamanhoMinimo ? limpo : null;
    }

    private static string Limpar(string valor)
    {
        var saida = new StringBuilder(valor.Length);
        var espacoPendente = false;

        foreach (var caractere in valor.Trim())
        {
            if (char.IsWhiteSpace(caractere))
            {
                espacoPendente = saida.Length > 0;
                continue;
            }

            if (char.IsControl(caractere))
            {
                continue;
            }

            if (espacoPendente)
            {
                saida.Append(' ');
                espacoPendente = false;
            }

            saida.Append(caractere);
        }

        return saida.ToString();
    }
}
