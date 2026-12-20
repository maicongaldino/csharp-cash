using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Migrations;

[DbContext(typeof(Banco))]
[Migration("20261218000200_Isolamento")]
public sealed class Isolamento : Migration
{
  protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
    DROP VIEW privado.ativas;
    CREATE FUNCTION privado.ativa(sid uuid, dono uuid) RETURNS boolean
    LANGUAGE sql SECURITY DEFINER STABLE SET search_path = pg_catalog AS $$
      SELECT EXISTS (SELECT FROM auth.sessions WHERE id=sid AND user_id=dono
          AND (not_after IS NULL OR not_after>now()))
    $$;
    REVOKE ALL ON FUNCTION privado.ativa(uuid,uuid) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION privado.ativa(uuid,uuid) TO cash_app;

    CREATE SCHEMA financeiro;
    GRANT USAGE ON SCHEMA financeiro TO cash_app;
    CREATE FUNCTION financeiro.usuario() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('cash.usuario',true),'')::uuid
    $$;

    CREATE TABLE financeiro.cartoes(
      usuario uuid NOT NULL DEFAULT financeiro.usuario(),
      id uuid NOT NULL,
      nome text NOT NULL CHECK(btrim(nome)<>''),
      limite_centavos bigint CHECK(limite_centavos>=0),
      arquivado boolean NOT NULL DEFAULT false,
      PRIMARY KEY(usuario,id)
    );
    ALTER TABLE financeiro.cartoes ENABLE ROW LEVEL SECURITY;
    ALTER TABLE financeiro.cartoes FORCE ROW LEVEL SECURITY;
    CREATE POLICY proprietario ON financeiro.cartoes
      USING (usuario=financeiro.usuario()) WITH CHECK (usuario=financeiro.usuario());
    GRANT SELECT,INSERT,UPDATE ON financeiro.cartoes TO cash_app;
    """);
}
