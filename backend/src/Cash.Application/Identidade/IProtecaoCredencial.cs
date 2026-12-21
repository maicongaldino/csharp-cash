namespace Cash.Application;

/// <summary>Protege a credencial de renovação com uma finalidade específica da sessão.</summary>
public interface IProtecaoCredencial
{
  byte[] Cifrar(Guid sessao, string valor);
  string Abrir(Guid sessao, byte[] valor);
}
