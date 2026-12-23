using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Migrations;

[DbContext(typeof(Banco))]
[Migration("20261218000300_RevogacaoGlobal")]
public sealed class RevogacaoGlobal : Migration
{
  protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
    CREATE TABLE privado.revogacoes(usuario uuid PRIMARY KEY, ate timestamptz NOT NULL);
    GRANT SELECT, INSERT, UPDATE ON privado.revogacoes TO cash_app;
    CREATE OR REPLACE FUNCTION privado.ativa(sid uuid, dono uuid) RETURNS boolean
    LANGUAGE sql SECURITY DEFINER STABLE SET search_path = pg_catalog AS $$
      SELECT EXISTS (
        SELECT FROM auth.sessions s
        WHERE s.id=sid AND s.user_id=dono AND (s.not_after IS NULL OR s.not_after>now())
          AND s.created_at > now()-interval '12 hours'
          AND NOT EXISTS (SELECT FROM privado.revogacoes r WHERE r.usuario=dono AND s.created_at<=r.ate)
      )
    $$;
    """);
}
