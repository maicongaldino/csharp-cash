using Cash.Application;
using Xunit;

public class IdentidadeTests
{
  [Fact]
  public void ExigeUsuarioESessaoValidos()
  {
    var id = Guid.NewGuid();
    foreach (var valor in new[] { null, "", "invalido", Guid.Empty.ToString() })
    {
      Assert.Null(Identidade.Criar(valor, id.ToString()));
      Assert.Null(Identidade.Criar(id.ToString(), valor));
    }
    Assert.Equal(new Identidade(id, id), Identidade.Criar(id.ToString(), id.ToString()));
  }
}
