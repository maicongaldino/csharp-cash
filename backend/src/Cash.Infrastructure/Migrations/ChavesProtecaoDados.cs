using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Migrations;

/// <summary>
/// Cria a tabela de armazenamento durável das chaves XML cifradas de ASP.NET Core Data Protection no schema privado.
/// </summary>
[DbContext(typeof(Banco))]
[Migration("20261222000100_ChavesProtecaoDados")]
public sealed class ChavesProtecaoDados : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        CREATE TABLE privado.chaves_protecao_dados (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            nome text NOT NULL,
            xml text NOT NULL,
            criado_em timestamptz NOT NULL DEFAULT now()
        );
        GRANT SELECT, INSERT ON privado.chaves_protecao_dados TO cash_app;
        """);
}
