using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Migrations;

[DbContext(typeof(Banco))]
[Migration("20261221000300_Cadastros")]
public sealed class Cadastros : Migration
{
  protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
    ALTER TABLE financeiro.cartoes ADD versao bigint NOT NULL DEFAULT 1 CHECK (versao>0);
    GRANT INSERT, UPDATE (dia,fim) ON financeiro.fixos TO cash_app;
    GRANT INSERT, UPDATE (descricao,categoria,centavos) ON financeiro.condicoes TO cash_app;
    CREATE TABLE financeiro.planos(
      usuario uuid PRIMARY KEY DEFAULT financeiro.usuario(),
      id uuid NOT NULL, versao bigint NOT NULL CHECK (versao>0),
      renda bigint NOT NULL CHECK (renda BETWEEN 0 AND 4503599627370495),
      guardado bigint NOT NULL CHECK (guardado BETWEEN 0 AND 4503599627370495),
      objetivo bigint NOT NULL CHECK (objetivo BETWEEN 0 AND 4503599627370495),
      percentual numeric NOT NULL CHECK (percentual BETWEEN 0 AND 100),
      nome text NOT NULL CHECK (length(nome)<=80 AND nome !~ '[[:cntrl:]]' AND nome=btrim(nome))
    );
    ALTER TABLE financeiro.planos ENABLE ROW LEVEL SECURITY;
    ALTER TABLE financeiro.planos FORCE ROW LEVEL SECURITY;
    CREATE POLICY proprietario ON financeiro.planos
      USING (usuario=financeiro.usuario()) WITH CHECK (usuario=financeiro.usuario());
    GRANT SELECT,INSERT,UPDATE ON financeiro.planos TO cash_app;
    """);
}
