namespace Cash.Application.Contracts.Autenticacao;

/// <summary>
/// Persiste e recupera elementos XML cifrados de chaves de Data Protection fora do sistema de arquivos do container.
/// </summary>
public interface IChavesProtecaoDadosRepository
{
    /// <summary>Retorna todos os documentos XML de chaves de proteção de dados ordenados por criação.</summary>
    IReadOnlyList<string> ListarXml();

    /// <summary>Armazena um novo documento XML cifrado de chave de proteção de dados.</summary>
    /// <param name="nome">Identificador amigável atribuído pelo sistema de Data Protection.</param>
    /// <param name="xml">Representação XML cifrada da chave.</param>
    void SalvarXml(string nome, string xml);
}
