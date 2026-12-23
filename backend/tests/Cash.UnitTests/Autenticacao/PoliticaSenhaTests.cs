using Cash.Application.Contracts.Autenticacao;
using Xunit;

namespace Cash.UnitTests.Autenticacao;

/// <summary>Limites Unicode de novas senhas.</summary>
public sealed class PoliticaSenhaTests
{
    [Fact]
    public void Aceita_DeveContarCaracteresEBytesSemTruncar()
    {
        Assert.False(PoliticaSenha.Aceita(null));
        Assert.False(PoliticaSenha.Aceita(new string(' ', 15)));
        Assert.False(PoliticaSenha.Aceita(new string('a', 13) + "🌙"));
        Assert.True(PoliticaSenha.Aceita(new string('a', 14) + "🌙"));
        Assert.True(PoliticaSenha.Aceita(new string('á', 36)));
        Assert.False(PoliticaSenha.Aceita(new string('á', 37)));
    }
}
