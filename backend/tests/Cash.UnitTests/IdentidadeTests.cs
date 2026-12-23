using Cash.Application.Contracts.Autenticacao;
using Xunit;

namespace Cash.UnitTests;

/// <summary>
/// Valida a normalização e rejeição de claims inválidas na criação de <see cref="Identidade"/>.
/// </summary>
public sealed class IdentidadeTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("invalido")]
    [InlineData("00000000-0000-0000-0000-000000000000")]
    public void Criar_QuandoUsuarioOuSessaoInvalido_DeveRetornarNulo(string? valorInvalido)
    {
        var valido = Guid.NewGuid().ToString("D");

        Assert.Null(Identidade.Criar(valorInvalido, valido));
        Assert.Null(Identidade.Criar(valido, valorInvalido));
    }

    [Fact]
    public void Criar_QuandoUsuarioESessaoValidos_DeveRetornarIdentidadeCorrespondente()
    {
        var usuario = Guid.NewGuid();
        var sessao = Guid.NewGuid();

        var identidade = Identidade.Criar(usuario.ToString("D"), sessao.ToString("D"));

        Assert.Equal(new Identidade(usuario, sessao), identidade);
    }
}
