using Cash.Application.Contracts.Autenticacao;
using Npgsql;

namespace Cash.Infrastructure.Repositories;

/// <summary>
/// Armazena chaves XML cifradas de ASP.NET Core Data Protection na tabela <c>privado.chaves_protecao_dados</c>.
/// </summary>
public sealed class ChavesProtecaoDadosRepository(NpgsqlDataSource banco) : IChavesProtecaoDadosRepository
{
    /// <inheritdoc />
    public IReadOnlyList<string> ListarXml()
    {
        using var comando = banco.CreateCommand(
            "SELECT xml FROM privado.chaves_protecao_dados ORDER BY id");
        using var leitor = comando.ExecuteReader();

        var resultados = new List<string>();
        while (leitor.Read())
        {
            resultados.Add(leitor.GetString(0));
        }

        return resultados;
    }

    /// <inheritdoc />
    public void SalvarXml(string nome, string xml)
    {
        using var comando = banco.CreateCommand(
            "INSERT INTO privado.chaves_protecao_dados (nome, xml) VALUES (@nome, @xml)");
        comando.Parameters.AddWithValue("nome", nome);
        comando.Parameters.AddWithValue("xml", xml);
        comando.ExecuteNonQuery();
    }
}
