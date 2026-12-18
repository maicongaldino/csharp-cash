using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Migrations;

[DbContext(typeof(Banco))]
[Migration("20261218000100_Fundacao")]
public sealed class Fundacao : Migration
{
  protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        CREATE SCHEMA privado;
        CREATE TABLE privado.sessoes (
            id uuid PRIMARY KEY CHECK(id <> '00000000-0000-0000-0000-000000000000'),
            usuario uuid NOT NULL CHECK(usuario <> '00000000-0000-0000-0000-000000000000'),
            referencia bytea UNIQUE CHECK(octet_length(referencia)=32),
            credencial bytea,
            atividade timestamptz NOT NULL DEFAULT now(),
            expira timestamptz NOT NULL DEFAULT now()+interval '12 hours',
            revogada boolean NOT NULL DEFAULT false,
            versao bigint NOT NULL DEFAULT 0
        );
        CREATE VIEW privado.ativas AS SELECT id,user_id AS usuario FROM auth.sessions
            WHERE not_after IS NULL OR not_after>now();
        GRANT USAGE ON SCHEMA privado TO cash_app;
        GRANT SELECT ON privado.ativas TO cash_app;
        GRANT SELECT, INSERT, UPDATE ON privado.sessoes TO cash_app;
        """);
}
