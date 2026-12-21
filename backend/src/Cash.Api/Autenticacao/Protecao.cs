using Cash.Application;
using Microsoft.AspNetCore.DataProtection;
using System.Text;

namespace Cash.Api;

public sealed class Protecao(IDataProtectionProvider chaves) : IProtecaoCredencial
{
  private IDataProtector Protetor(Guid sessao) => chaves.CreateProtector("cash.refresh.v1", sessao.ToString());
  public byte[] Cifrar(Guid sessao, string valor) => Protetor(sessao).Protect(Encoding.UTF8.GetBytes(valor));
  public string Abrir(Guid sessao, byte[] valor) => Encoding.UTF8.GetString(Protetor(sessao).Unprotect(valor));
}
