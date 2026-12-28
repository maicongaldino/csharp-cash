using Cash.Application.Contracts.Autenticacao;
using Xunit;

namespace Cash.UnitTests.Autenticacao;

/// <summary>
/// Valida normalização, limites de tamanho e extração segura de nome ou apelido de usuário.
/// </summary>
public sealed class PoliticaNomeUsuarioTests
{
    [Theory]
    [InlineData(null, true, null)]
    [InlineData("", true, null)]
    [InlineData("   ", true, null)]
    [InlineData("  Ana   Maria  ", true, "Ana Maria")]
    [InlineData("Jo\u0000ão\tSilva", true, "João Silva")]
    [InlineData("A", false, null)]
    public void TentarNormalizar_DeveValidarESanitizarNomeOpcional(
        string? entrada,
        bool validoEsperado,
        string? normalizadoEsperado)
    {
        var valido = PoliticaNomeUsuario.TentarNormalizar(entrada, out var normalizado);

        Assert.Equal(validoEsperado, valido);
        Assert.Equal(normalizadoEsperado, normalizado);
    }

    [Fact]
    public void TentarNormalizar_DeveRejeitarNomeAcimaDe60Caracteres()
    {
        var longo = new string('a', 61);

        var valido = PoliticaNomeUsuario.TentarNormalizar(longo, out var normalizado);

        Assert.False(valido);
        Assert.Null(normalizado);
    }

    [Fact]
    public void ExtrairSugestao_DeveTruncarMetadadosExternosNoLimiteESanitizar()
    {
        var bruto = "  " + new string('M', 75) + "\r\n";

        var sugestao = PoliticaNomeUsuario.ExtrairSugestao(bruto);

        Assert.NotNull(sugestao);
        Assert.Equal(60, sugestao.Length);
        Assert.Equal(new string('M', 60), sugestao);
    }
}
