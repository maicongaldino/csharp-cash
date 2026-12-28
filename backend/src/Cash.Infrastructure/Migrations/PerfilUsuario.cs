using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Migrations;

[DbContext(typeof(Banco))]
[Migration("20261227000100_PerfilUsuario")]
public sealed class PerfilUsuario : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        CREATE TABLE privado.perfis (
            usuario uuid PRIMARY KEY CHECK (usuario <> '00000000-0000-0000-0000-000000000000'),
            nome text NOT NULL CHECK (length(nome) <= 60 AND nome !~ '[[:cntrl:]]' AND nome = btrim(nome)),
            editado_manualmente boolean NOT NULL DEFAULT false,
            atualizado_em timestamptz NOT NULL DEFAULT now()
        );

        GRANT SELECT, INSERT, UPDATE, DELETE ON privado.perfis TO cash_app;

        CREATE OR REPLACE FUNCTION privado.excluir_conta(dono uuid) RETURNS void
        LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
        BEGIN
            IF dono IS NULL OR dono = '00000000-0000-0000-0000-000000000000'::uuid THEN
                RAISE EXCEPTION 'Identificador de conta inválido.';
            END IF;

            PERFORM pg_catalog.set_config('cash.usuario', dono::text, true);

            DELETE FROM financeiro.transacoes WHERE usuario = dono;
            DELETE FROM financeiro.condicoes WHERE usuario = dono;
            DELETE FROM financeiro.fixos WHERE usuario = dono;
            DELETE FROM financeiro.cartoes WHERE usuario = dono;
            DELETE FROM financeiro.planos WHERE usuario = dono;
            DELETE FROM financeiro.recibos WHERE usuario = dono;
            DELETE FROM financeiro.outbox WHERE usuario = dono;
            DELETE FROM financeiro.revisoes WHERE usuario = dono;
            DELETE FROM privado.perfis WHERE usuario = dono;
            DELETE FROM privado.sessoes WHERE usuario = dono;
            DELETE FROM privado.revogacoes WHERE usuario = dono;
        END;
        $$;

        REVOKE ALL ON FUNCTION privado.excluir_conta(uuid) FROM PUBLIC;
        GRANT EXECUTE ON FUNCTION privado.excluir_conta(uuid) TO cash_app;
        """);
}
