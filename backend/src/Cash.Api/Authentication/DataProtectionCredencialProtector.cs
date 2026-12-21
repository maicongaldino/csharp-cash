using System.Text;
using Cash.Application.Contratos.Autenticacao;
using Microsoft.AspNetCore.DataProtection;

namespace Cash.Api.Authentication;

/// <summary>
/// Protege refresh tokens de sessões Web usando ASP.NET Core Data Protection isolado por propósito e identificador de sessão.
/// </summary>
public sealed class DataProtectionCredencialProtector(IDataProtectionProvider provedorChaves) : ICredencialProtector
{
    private const string Proposito = "cash.refresh.v1";

    /// <inheritdoc/>
    public byte[] Cifrar(Guid sessao, string valor) =>
        CriarProtetor(sessao).Protect(Encoding.UTF8.GetBytes(valor));

    /// <inheritdoc/>
    public string Abrir(Guid sessao, byte[] valor) =>
        Encoding.UTF8.GetString(CriarProtetor(sessao).Unprotect(valor));

    private IDataProtector CriarProtetor(Guid sessao) =>
        provedorChaves.CreateProtector(Proposito, sessao.ToString());
}
