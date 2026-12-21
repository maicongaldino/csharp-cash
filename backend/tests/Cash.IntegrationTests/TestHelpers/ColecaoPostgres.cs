using Xunit;

namespace Cash.IntegrationTests.TestHelpers;

/// <summary>
/// Coleção xUnit que compartilha uma única inicialização de schema, migrations e role restrita no PostgreSQL descartável.
/// </summary>
[CollectionDefinition(Nome)]
public sealed class ColecaoPostgres : ICollectionFixture<BancoDeTestesFixture>
{
    /// <summary>Nome da coleção de testes de integração apoiados em PostgreSQL.</summary>
    public const string Nome = "Postgres";
}
