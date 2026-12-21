using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Migrations;

[DbContext(typeof(Banco))]
[Migration("20261221000100_Registros")]
public sealed class Registros : Migration
{
  protected override void Up(MigrationBuilder migrationBuilder)
  {
    migrationBuilder.Sql("""
      ALTER TABLE financeiro.revisoes ADD COLUMN geracao uuid NOT NULL DEFAULT gen_random_uuid();
      CREATE TABLE financeiro.fixos (
        usuario uuid DEFAULT financeiro.usuario(), id uuid, versao bigint NOT NULL CHECK (versao > 0),
        dia smallint NOT NULL CHECK (dia BETWEEN 1 AND 31),
        fim date CHECK (extract(day FROM fim)=1),
        PRIMARY KEY(usuario,id)
      );
      -- Cada condição vale até a próxima mudança ou o encerramento inclusivo do fixo.
      CREATE TABLE financeiro.condicoes (
        usuario uuid DEFAULT financeiro.usuario(), fixo uuid, inicio date CHECK (extract(day FROM inicio)=1),
        descricao text NOT NULL, categoria text NOT NULL,
        centavos bigint NOT NULL CHECK (centavos BETWEEN 1 AND 4503599627370495),
        PRIMARY KEY(usuario,fixo,inicio),
        FOREIGN KEY(usuario,fixo) REFERENCES financeiro.fixos
      );
      CREATE TABLE financeiro.transacoes (
        usuario uuid DEFAULT financeiro.usuario(), id uuid, versao bigint NOT NULL DEFAULT 1 CHECK (versao>0),
        tipo text NOT NULL CHECK (tipo IN ('receita','despesa')),
        descricao text NOT NULL CHECK (btrim(descricao)<>''), categoria text NOT NULL,
        centavos bigint NOT NULL CHECK (centavos BETWEEN 1 AND 4503599627370495),
        data date NOT NULL, meio text NOT NULL CHECK (meio IN ('pix','dinheiro','cartao')),
        cartao uuid, fixo uuid, competencia date CHECK (extract(day FROM competencia)=1),
        CHECK ((cartao IS NOT NULL) = (meio='cartao')),
        CHECK ((fixo IS NOT NULL) = (competencia IS NOT NULL)),
        CHECK (fixo IS NULL OR tipo='despesa'),
        PRIMARY KEY(usuario,id), UNIQUE(usuario,fixo,competencia),
        FOREIGN KEY(usuario,cartao) REFERENCES financeiro.cartoes,
        FOREIGN KEY(usuario,fixo) REFERENCES financeiro.fixos
      );
      CREATE INDEX por_data ON financeiro.transacoes(usuario,data,id);
      CREATE TABLE financeiro.recibos (
        usuario uuid DEFAULT financeiro.usuario(), chave uuid, conteudo bytea NOT NULL,
        id uuid NOT NULL, versao bigint NOT NULL, revisao bigint NOT NULL,
        PRIMARY KEY(usuario,chave), UNIQUE(usuario,revisao)
      );
      CREATE TABLE financeiro.outbox (
        usuario uuid NOT NULL DEFAULT financeiro.usuario(), id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        geracao uuid NOT NULL, revisao bigint NOT NULL, criado timestamptz NOT NULL DEFAULT clock_timestamp(),
        UNIQUE(usuario,geracao,revisao)
      );
      GRANT INSERT ON financeiro.transacoes, financeiro.recibos, financeiro.outbox TO cash_app;
      GRANT UPDATE (versao) ON financeiro.fixos TO cash_app;
      """);
    foreach (var tabela in new[] { "fixos", "condicoes", "transacoes", "recibos", "outbox" })
      migrationBuilder.Sql($"""
        ALTER TABLE financeiro.{tabela} ENABLE ROW LEVEL SECURITY;
        ALTER TABLE financeiro.{tabela} FORCE ROW LEVEL SECURITY;
        CREATE POLICY proprietario ON financeiro.{tabela}
          USING (usuario=financeiro.usuario()) WITH CHECK (usuario=financeiro.usuario());
        GRANT SELECT ON financeiro.{tabela} TO cash_app;
        """);
  }
}
