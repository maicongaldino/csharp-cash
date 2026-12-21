namespace Cash.Application.Contratos.Autenticacao;

/// <summary>
/// Cifra e decifra credenciais de renovação vinculando a finalidade criptográfica à sessão específica.
/// </summary>
public interface ICredencialProtector
{
    /// <summary>Cifra o texto sensível para persistência segura vinculada à sessão.</summary>
    /// <param name="sessao">Identificador da sessão proprietária da credencial.</param>
    /// <param name="valor">Valor em texto claro a proteger.</param>
    /// <returns>Carga protegida em bytes.</returns>
    byte[] Cifrar(Guid sessao, string valor);

    /// <summary>Decifra uma carga previamente protegida para a mesma sessão.</summary>
    /// <param name="sessao">Identificador da sessão proprietária da credencial.</param>
    /// <param name="valor">Carga protegida em bytes.</param>
    /// <returns>Texto claro original.</returns>
    string Abrir(Guid sessao, byte[] valor);
}
