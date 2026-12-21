using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Migrations;

[DbContext(typeof(Banco))]
[Migration("20261220000100_RevisoesPorConta")]
public sealed class RevisoesPorConta : Migration
{
  protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
    CREATE TABLE financeiro.revisoes (
      usuario uuid PRIMARY KEY DEFAULT financeiro.usuario(),
      revisao bigint NOT NULL CHECK (revisao > 0)
    );
    ALTER TABLE financeiro.revisoes ENABLE ROW LEVEL SECURITY;
    ALTER TABLE financeiro.revisoes FORCE ROW LEVEL SECURITY;
    CREATE POLICY proprietario ON financeiro.revisoes
      USING (usuario = financeiro.usuario()) WITH CHECK (usuario = financeiro.usuario());
    GRANT SELECT, INSERT (revisao), UPDATE (revisao) ON financeiro.revisoes TO cash_app;
    """);
}
