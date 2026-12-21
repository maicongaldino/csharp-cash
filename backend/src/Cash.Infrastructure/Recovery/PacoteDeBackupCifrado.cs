using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Cash.Infrastructure.Recovery;

/// <summary>
/// Envelope criptográfico autocontido de uma cópia externa cifrada com AES-256-GCM e manifesto autenticado por HMAC-SHA256.
/// Nunca contém chaves de proteção (Data Protection) nem credenciais de acesso ao banco.
/// </summary>
public sealed record PacoteDeBackupCifrado(
    ManifestoDeBackup Manifesto,
    string NonceBase64,
    string TagBase64,
    string DadosCifradosBase64,
    string AssinaturaManifestoBase64)
{
    private const int VersaoAtual = 1;
    private const int TamanhoChaveBytes = 32;
    private const int TamanhoNonceBytes = 12;
    private const int TamanhoTagBytes = 16;

    /// <summary>
    /// Cifra a carga JSON do snapshot usando AES-256-GCM com AAD derivado do manifesto e assina o manifesto com HMAC-SHA256.
    /// </summary>
    public static PacoteDeBackupCifrado Criar(
        byte[] conteudoClaroUtf8,
        string chaveId,
        byte[] chaveCifragem,
        byte[] chaveAutenticacao,
        string ultimaMigration,
        IReadOnlyDictionary<string, int> contagensPorTabela,
        DateTimeOffset criadoEmUtc)
    {
        ValidarChave(chaveCifragem, nameof(chaveCifragem));
        ValidarChave(chaveAutenticacao, nameof(chaveAutenticacao));

        if (string.IsNullOrWhiteSpace(chaveId))
        {
            throw new ArgumentException("Identificador da chave de backup é obrigatório.", nameof(chaveId));
        }

        var hashConteudo = Convert.ToHexString(SHA256.HashData(conteudoClaroUtf8));
        var manifesto = new ManifestoDeBackup(
            VersaoAtual,
            chaveId,
            criadoEmUtc,
            ultimaMigration,
            hashConteudo,
            contagensPorTabela);

        var manifestoBytes = JsonSerializer.SerializeToUtf8Bytes(manifesto);
        var assinatura = HMACSHA256.HashData(chaveAutenticacao, manifestoBytes);

        var nonce = RandomNumberGenerator.GetBytes(TamanhoNonceBytes);
        var cifrado = new byte[conteudoClaroUtf8.Length];
        var tag = new byte[TamanhoTagBytes];

        using (var aes = new AesGcm(chaveCifragem, TamanhoTagBytes))
        {
            aes.Encrypt(nonce, conteudoClaroUtf8, cifrado, tag, associatedData: manifestoBytes);
        }

        return new PacoteDeBackupCifrado(
            manifesto,
            Convert.ToBase64String(nonce),
            Convert.ToBase64String(tag),
            Convert.ToBase64String(cifrado),
            Convert.ToBase64String(assinatura));
    }

    /// <summary>
    /// Valida a assinatura HMAC do manifesto, decifra o snapshot com AES-256-GCM e confere o SHA-256 do conteúdo claro.
    /// </summary>
    /// <exception cref="CryptographicException">Quando a chave está ausente/incorreta ou o pacote foi adulterado.</exception>
    public byte[] Abrir(byte[]? chaveCifragem, byte[]? chaveAutenticacao)
    {
        if (chaveCifragem is not { Length: TamanhoChaveBytes } || chaveAutenticacao is not { Length: TamanhoChaveBytes })
        {
            throw new CryptographicException("Chaves de recuperação ausentes ou com tamanho inválido.");
        }

        var manifestoBytes = JsonSerializer.SerializeToUtf8Bytes(Manifesto);
        var assinaturaEsperada = HMACSHA256.HashData(chaveAutenticacao, manifestoBytes);
        var assinaturaInformada = Convert.FromBase64String(AssinaturaManifestoBase64);

        if (!CryptographicOperations.FixedTimeEquals(assinaturaEsperada, assinaturaInformada))
        {
            throw new CryptographicException("Assinatura do manifesto de backup inválida.");
        }

        var nonce = Convert.FromBase64String(NonceBase64);
        var tag = Convert.FromBase64String(TagBase64);
        var cifrado = Convert.FromBase64String(DadosCifradosBase64);
        var claro = new byte[cifrado.Length];

        using (var aes = new AesGcm(chaveCifragem, TamanhoTagBytes))
        {
            aes.Decrypt(nonce, cifrado, tag, claro, associatedData: manifestoBytes);
        }

        var hashCalculado = Convert.ToHexString(SHA256.HashData(claro));
        if (!CryptographicOperations.FixedTimeEquals(
            Encoding.ASCII.GetBytes(hashCalculado),
            Encoding.ASCII.GetBytes(Manifesto.Sha256ConteudoClaro)))
        {
            throw new CryptographicException("Integridade SHA-256 do conteúdo restaurado divergiu do manifesto.");
        }

        return claro;
    }

    private static void ValidarChave(byte[] chave, string nomeParametro)
    {
        if (chave is not { Length: TamanhoChaveBytes })
        {
            throw new ArgumentException("A chave deve conter exatamente 32 bytes (256 bits).", nomeParametro);
        }
    }
}
