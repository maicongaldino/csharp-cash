using System.Buffers;

namespace Cash.Application.Contracts.Autenticacao;

/// <summary>
/// Centraliza a validação e normalização da foto de perfil, aceitando URLs confiáveis do Google
/// ou imagens inline em Data URI (WebP, JPEG ou PNG de até 32 KB validadas por magic bytes).
/// </summary>
public static class PoliticaFotoUsuario
{
    /// <summary>Comprimento máximo permitido para URLs externas da foto de perfil.</summary>
    public const int TamanhoMaximoUrl = 512;

    /// <summary>Tamanho máximo permitido, em bytes decodificados, para fotos enviadas em Data URI.</summary>
    public const int TamanhoMaximoBytesImagem = 32 * 1024;

    /// <summary>Comprimento máximo armazenado para a coluna <c>foto_url</c> no banco de dados.</summary>
    public const int TamanhoMaximoArmazenado = 45_000;

    private const string SufixoHostPermitido = ".googleusercontent.com";
    private const string PrefixoWebp = "data:image/webp;base64,";
    private const string PrefixoJpeg = "data:image/jpeg;base64,";
    private const string PrefixoPng = "data:image/png;base64,";

    private static ReadOnlySpan<byte> AssinaturaPng => [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

    /// <summary>
    /// Valida e normaliza a foto de perfil, aceitando URLs HTTPS em subdomínios de
    /// <c>googleusercontent.com</c> ou Data URIs base64 de imagens WebP, JPEG ou PNG de até 32 KB.
    /// </summary>
    public static string? Normalizar(string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor))
        {
            return null;
        }

        var limpo = valor.Trim();
        if (limpo.Length > TamanhoMaximoArmazenado || limpo.Any(char.IsControl))
        {
            return null;
        }

        return limpo.StartsWith("data:", StringComparison.OrdinalIgnoreCase)
            ? NormalizarDataUri(limpo)
            : NormalizarUrlExterna(limpo);
    }

    private static string? NormalizarUrlExterna(string limpo)
    {
        if (limpo.Length > TamanhoMaximoUrl)
        {
            return null;
        }

        if (!Uri.TryCreate(limpo, UriKind.Absolute, out var uri))
        {
            return null;
        }

        if (uri.Scheme != Uri.UriSchemeHttps
            || !string.IsNullOrEmpty(uri.UserInfo)
            || !string.IsNullOrEmpty(uri.Fragment))
        {
            return null;
        }

        if (uri.Host.Length <= SufixoHostPermitido.Length
            || !uri.Host.EndsWith(SufixoHostPermitido, StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        return limpo;
    }

    private static string? NormalizarDataUri(string limpo)
    {
        string prefixoCanonico;
        if (limpo.StartsWith(PrefixoWebp, StringComparison.OrdinalIgnoreCase))
        {
            prefixoCanonico = PrefixoWebp;
        }
        else if (limpo.StartsWith(PrefixoJpeg, StringComparison.OrdinalIgnoreCase))
        {
            prefixoCanonico = PrefixoJpeg;
        }
        else if (limpo.StartsWith(PrefixoPng, StringComparison.OrdinalIgnoreCase))
        {
            prefixoCanonico = PrefixoPng;
        }
        else
        {
            return null;
        }

        var base64 = limpo[prefixoCanonico.Length..];
        if (string.IsNullOrEmpty(base64) || base64.Any(char.IsWhiteSpace))
        {
            return null;
        }

        var buffer = ArrayPool<byte>.Shared.Rent(TamanhoMaximoBytesImagem);
        try
        {
            if (!Convert.TryFromBase64String(base64, buffer.AsSpan(0, TamanhoMaximoBytesImagem), out var bytesEscritos))
            {
                return null;
            }

            if (bytesEscritos <= 0 || bytesEscritos > TamanhoMaximoBytesImagem)
            {
                return null;
            }

            var bytes = buffer.AsSpan(0, bytesEscritos);
            var assinaturaValida = prefixoCanonico switch {
                PrefixoWebp => EhWebpValido(bytes),
                PrefixoJpeg => EhJpegValido(bytes),
                PrefixoPng => EhPngValido(bytes),
                _ => false
            };

            return assinaturaValida ? prefixoCanonico + base64 : null;
        }
        finally
        {
            ArrayPool<byte>.Shared.Return(buffer);
        }
    }

    private static bool EhWebpValido(ReadOnlySpan<byte> bytes) =>
        bytes.Length >= 12
        && bytes[..4].SequenceEqual("RIFF"u8)
        && bytes[8..12].SequenceEqual("WEBP"u8);

    private static bool EhJpegValido(ReadOnlySpan<byte> bytes) =>
        bytes.Length >= 3
        && bytes[0] == 0xFF
        && bytes[1] == 0xD8
        && bytes[2] == 0xFF;

    private static bool EhPngValido(ReadOnlySpan<byte> bytes) =>
        bytes.Length >= 8
        && bytes[..8].SequenceEqual(AssinaturaPng);
}
