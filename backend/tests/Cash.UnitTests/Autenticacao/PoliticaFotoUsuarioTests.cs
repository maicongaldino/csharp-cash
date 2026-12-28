using System.Text;
using Cash.Application.Contracts.Autenticacao;
using Xunit;

namespace Cash.UnitTests.Autenticacao;

/// <summary>
/// Valida normalização, domínio permitido, esquema HTTPS, Data URIs de imagem (magic bytes) e limites da foto de perfil.
/// </summary>
public sealed class PoliticaFotoUsuarioTests
{
    [Theory]
    [InlineData("https://lh3.googleusercontent.com/a/ACg8ocKexemplo=s96-c", "https://lh3.googleusercontent.com/a/ACg8ocKexemplo=s96-c")]
    [InlineData("  https://lh3.googleusercontent.com/a/avatar-123  ", "https://lh3.googleusercontent.com/a/avatar-123")]
    [InlineData("https://LH4.GOOGLEUSERCONTENT.COM/a/avatar", "https://LH4.GOOGLEUSERCONTENT.COM/a/avatar")]
    public void Normalizar_DeveAceitarUrlsHttpsDeSubdominioGoogleUserContent(
        string entrada,
        string esperado)
    {
        var resultado = PoliticaFotoUsuario.Normalizar(entrada);

        Assert.Equal(esperado, resultado);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("http://lh3.googleusercontent.com/a/avatar")]
    [InlineData("https://googleusercontent.com/a/avatar")]
    [InlineData("https://.googleusercontent.com/a/avatar")]
    [InlineData("https://evil.googleusercontent.com.attacker.invalid/a/avatar")]
    [InlineData("https://example.invalid/avatar.png")]
    [InlineData("https://usuario:senha@lh3.googleusercontent.com/a/avatar")]
    [InlineData("https://lh3.googleusercontent.com/a/avatar#secao")]
    [InlineData("javascript:alert(1)")]
    [InlineData("/caminho/relativo.png")]
    public void Normalizar_DeveRejeitarEsquemaDominioCredenciaisOuFragmentoInvalidos(string? entrada)
    {
        var resultado = PoliticaFotoUsuario.Normalizar(entrada);

        Assert.Null(resultado);
    }

    [Fact]
    public void Normalizar_DeveRejeitarUrlAcimaDoLimiteMaximo()
    {
        const string prefixo = "https://lh3.googleusercontent.com/a/";
        var noLimite = prefixo + new string('a', PoliticaFotoUsuario.TamanhoMaximoUrl - prefixo.Length);
        var acimaDoLimite = noLimite + "x";

        Assert.Equal(noLimite, PoliticaFotoUsuario.Normalizar(noLimite));
        Assert.Null(PoliticaFotoUsuario.Normalizar(acimaDoLimite));
    }

    [Fact]
    public void Normalizar_DeveAceitarDataUrisValidosDeWebpJpegEPng()
    {
        var webp = CriarDataUriWebp(64);
        var jpeg = "data:image/jpeg;base64," + Convert.ToBase64String([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10]);
        var png = "data:image/png;base64," + Convert.ToBase64String([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00]);
        var webpComEspacosEPorCaixaAlta = "  DATA:IMAGE/WEBP;BASE64," + webp["data:image/webp;base64,".Length..] + "  ";

        Assert.Equal(webp, PoliticaFotoUsuario.Normalizar(webp));
        Assert.Equal(jpeg, PoliticaFotoUsuario.Normalizar(jpeg));
        Assert.Equal(png, PoliticaFotoUsuario.Normalizar(png));
        Assert.Equal(webp, PoliticaFotoUsuario.Normalizar(webpComEspacosEPorCaixaAlta));
    }

    [Fact]
    public void Normalizar_DeveRejeitarSvgMagicBytesFalsosBase64CorrompidoEImagemAcimaDe32Kb()
    {
        var svg = "data:image/svg+xml;base64," + Convert.ToBase64String(Encoding.UTF8.GetBytes("<svg xmlns='http://www.w3.org/2000/svg'/>"));
        var textoDisfarcadoDeWebp = "data:image/webp;base64," + Convert.ToBase64String(Encoding.UTF8.GetBytes("nao-e-uma-imagem-webp-valida"));
        var jpegDisfarcadoDePng = "data:image/png;base64," + Convert.ToBase64String([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46]);
        var base64Corrompido = "data:image/webp;base64,!!!base64-invalido===";
        var base64ComEspacoInterno = "data:image/jpeg;base64,/9j/ 4AAQ";
        var noLimite32Kb = CriarDataUriWebp(PoliticaFotoUsuario.TamanhoMaximoBytesImagem);
        var acimaDe32Kb = CriarDataUriWebp(PoliticaFotoUsuario.TamanhoMaximoBytesImagem + 1);

        Assert.Null(PoliticaFotoUsuario.Normalizar(svg));
        Assert.Null(PoliticaFotoUsuario.Normalizar(textoDisfarcadoDeWebp));
        Assert.Null(PoliticaFotoUsuario.Normalizar(jpegDisfarcadoDePng));
        Assert.Null(PoliticaFotoUsuario.Normalizar(base64Corrompido));
        Assert.Null(PoliticaFotoUsuario.Normalizar(base64ComEspacoInterno));
        Assert.Equal(noLimite32Kb, PoliticaFotoUsuario.Normalizar(noLimite32Kb));
        Assert.Null(PoliticaFotoUsuario.Normalizar(acimaDe32Kb));
    }

    private static string CriarDataUriWebp(int tamanhoBytes)
    {
        var bytes = new byte[tamanhoBytes];
        bytes[0] = (byte)'R';
        bytes[1] = (byte)'I';
        bytes[2] = (byte)'F';
        bytes[3] = (byte)'F';
        bytes[8] = (byte)'W';
        bytes[9] = (byte)'E';
        bytes[10] = (byte)'B';
        bytes[11] = (byte)'P';
        return "data:image/webp;base64," + Convert.ToBase64String(bytes);
    }
}
