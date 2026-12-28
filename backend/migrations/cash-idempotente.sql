CREATE TABLE IF NOT EXISTS "__EFMigrationsHistory" (
    "MigrationId" character varying(150) NOT NULL,
    "ProductVersion" character varying(32) NOT NULL,
    CONSTRAINT "PK___EFMigrationsHistory" PRIMARY KEY ("MigrationId")
);

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261218000100_Fundacao') THEN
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
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261218000100_Fundacao') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261218000100_Fundacao', '10.0.15');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261218000200_Isolamento') THEN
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
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261218000200_Isolamento') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261218000200_Isolamento', '10.0.15');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261218000300_RevogacaoGlobal') THEN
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
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261218000300_RevogacaoGlobal') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261218000300_RevogacaoGlobal', '10.0.15');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261220000100_RevisoesPorConta') THEN
    CREATE TABLE financeiro.revisoes (
      usuario uuid PRIMARY KEY DEFAULT financeiro.usuario(),
      revisao bigint NOT NULL CHECK (revisao > 0)
    );
    ALTER TABLE financeiro.revisoes ENABLE ROW LEVEL SECURITY;
    ALTER TABLE financeiro.revisoes FORCE ROW LEVEL SECURITY;
    CREATE POLICY proprietario ON financeiro.revisoes
      USING (usuario = financeiro.usuario()) WITH CHECK (usuario = financeiro.usuario());
    GRANT SELECT, INSERT (revisao), UPDATE (revisao) ON financeiro.revisoes TO cash_app;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261220000100_RevisoesPorConta') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261220000100_RevisoesPorConta', '10.0.15');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000100_Registros') THEN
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
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000100_Registros') THEN
    ALTER TABLE financeiro.fixos ENABLE ROW LEVEL SECURITY;
    ALTER TABLE financeiro.fixos FORCE ROW LEVEL SECURITY;
    CREATE POLICY proprietario ON financeiro.fixos
      USING (usuario=financeiro.usuario()) WITH CHECK (usuario=financeiro.usuario());
    GRANT SELECT ON financeiro.fixos TO cash_app;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000100_Registros') THEN
    ALTER TABLE financeiro.condicoes ENABLE ROW LEVEL SECURITY;
    ALTER TABLE financeiro.condicoes FORCE ROW LEVEL SECURITY;
    CREATE POLICY proprietario ON financeiro.condicoes
      USING (usuario=financeiro.usuario()) WITH CHECK (usuario=financeiro.usuario());
    GRANT SELECT ON financeiro.condicoes TO cash_app;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000100_Registros') THEN
    ALTER TABLE financeiro.transacoes ENABLE ROW LEVEL SECURITY;
    ALTER TABLE financeiro.transacoes FORCE ROW LEVEL SECURITY;
    CREATE POLICY proprietario ON financeiro.transacoes
      USING (usuario=financeiro.usuario()) WITH CHECK (usuario=financeiro.usuario());
    GRANT SELECT ON financeiro.transacoes TO cash_app;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000100_Registros') THEN
    ALTER TABLE financeiro.recibos ENABLE ROW LEVEL SECURITY;
    ALTER TABLE financeiro.recibos FORCE ROW LEVEL SECURITY;
    CREATE POLICY proprietario ON financeiro.recibos
      USING (usuario=financeiro.usuario()) WITH CHECK (usuario=financeiro.usuario());
    GRANT SELECT ON financeiro.recibos TO cash_app;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000100_Registros') THEN
    ALTER TABLE financeiro.outbox ENABLE ROW LEVEL SECURITY;
    ALTER TABLE financeiro.outbox FORCE ROW LEVEL SECURITY;
    CREATE POLICY proprietario ON financeiro.outbox
      USING (usuario=financeiro.usuario()) WITH CHECK (usuario=financeiro.usuario());
    GRANT SELECT ON financeiro.outbox TO cash_app;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000100_Registros') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261221000100_Registros', '10.0.15');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000200_Despacho') THEN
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
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000200_Despacho') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261221000200_Despacho', '10.0.15');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000300_Cadastros') THEN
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
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261221000300_Cadastros') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261221000300_Cadastros', '10.0.15');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261222000100_ChavesProtecaoDados') THEN
    CREATE TABLE privado.chaves_protecao_dados (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        nome text NOT NULL,
        xml text NOT NULL,
        criado_em timestamptz NOT NULL DEFAULT now()
    );
    GRANT SELECT, INSERT ON privado.chaves_protecao_dados TO cash_app;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261222000100_ChavesProtecaoDados') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261222000100_ChavesProtecaoDados', '10.0.15');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261224000100_ExclusaoConta') THEN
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
        DELETE FROM privado.sessoes WHERE usuario = dono;
        DELETE FROM privado.revogacoes WHERE usuario = dono;
    END;
    $$;

    REVOKE ALL ON FUNCTION privado.excluir_conta(uuid) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION privado.excluir_conta(uuid) TO cash_app;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261224000100_ExclusaoConta') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261224000100_ExclusaoConta', '10.0.15');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227000100_PerfilUsuario') THEN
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
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261227000100_PerfilUsuario') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261227000100_PerfilUsuario', '10.0.15');
    END IF;
END $EF$;
COMMIT;

START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261228000100_FotoPerfilUsuario') THEN
    ALTER TABLE privado.perfis
        ADD COLUMN foto_url text NULL CHECK (foto_url IS NULL OR (char_length(foto_url) BETWEEN 1 AND 45000 AND foto_url = btrim(foto_url) AND foto_url !~ '[[:cntrl:]]')),
        ADD COLUMN foto_editada_manualmente boolean NOT NULL DEFAULT false;
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261228000100_FotoPerfilUsuario') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261228000100_FotoPerfilUsuario', '10.0.15');
    END IF;
END $EF$;
COMMIT;
