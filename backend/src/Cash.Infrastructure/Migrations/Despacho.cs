using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Cash.Infrastructure.Migrations;

[DbContext(typeof(Banco))]
[Migration("20261221000200_Despacho")]
public sealed class Despacho : Migration
{
  protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
    ALTER TABLE financeiro.outbox
      ADD nome text NOT NULL DEFAULT 'ContaAlterada',
      ADD versao integer NOT NULL DEFAULT 1,
      ADD reserva uuid,
      ADD tentativas integer NOT NULL DEFAULT 0,
      ADD proxima timestamptz DEFAULT clock_timestamp(),
      ADD concluido timestamptz,
      ADD falha text;
    CREATE INDEX pendentes ON financeiro.outbox(proxima,criado) WHERE proxima IS NOT NULL;
    CREATE INDEX concluidos ON financeiro.outbox(concluido) WHERE concluido IS NOT NULL;
    CREATE POLICY despacho ON financeiro.outbox TO CURRENT_USER USING (true);
    REVOKE INSERT ON financeiro.outbox FROM cash_app;
    GRANT INSERT (geracao,revisao) ON financeiro.outbox TO cash_app;

    CREATE FUNCTION financeiro.reservar() RETURNS SETOF financeiro.outbox
    LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
      DELETE FROM financeiro.outbox WHERE id IN (
        SELECT id FROM financeiro.outbox WHERE concluido < now()-interval '7 days'
        ORDER BY concluido LIMIT 100 FOR UPDATE SKIP LOCKED
      );
      UPDATE financeiro.outbox SET reserva=gen_random_uuid(), tentativas=tentativas+1,
        proxima=now()+interval '30 seconds'
      WHERE id IN (
        SELECT id FROM financeiro.outbox WHERE proxima<=now()
        ORDER BY proxima,criado LIMIT 10 FOR UPDATE SKIP LOCKED
      ) RETURNING *
    $$;

    CREATE FUNCTION financeiro.finalizar(evento uuid, posse uuid, sucesso boolean) RETURNS void
    LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
      UPDATE financeiro.outbox SET reserva=NULL,
        concluido=CASE WHEN sucesso THEN now() END,
        falha=CASE WHEN NOT sucesso THEN 'envio' END,
        proxima=CASE WHEN NOT sucesso AND tentativas<8
          THEN now()+interval '1 second'*power(2,tentativas) END
      WHERE id=evento AND reserva=posse
    $$;
    CREATE FUNCTION financeiro.idade_pendente() RETURNS double precision
    LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
      SELECT coalesce(extract(epoch FROM now()-min(criado)),0)
      FROM financeiro.outbox WHERE concluido IS NULL
    $$;
    REVOKE ALL ON FUNCTION financeiro.reservar(), financeiro.finalizar(uuid,uuid,boolean),
      financeiro.idade_pendente() FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION financeiro.reservar(), financeiro.finalizar(uuid,uuid,boolean),
      financeiro.idade_pendente() TO cash_app;
    """);
}
