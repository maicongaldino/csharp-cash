import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/app/core/persistence/sqlite/migrations/migrations.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { aplicarMigrations, IDENTIFICADOR_BANCO } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

function criarBanco() {
  const db = new DatabaseSync(':memory:');
  return {
    db,
    exec: (comando) => typeof comando === 'string' ? db.exec(comando) : db.prepare(comando.sql).run(...comando.bind),
    selectObjects: (sql, parametros) => db.prepare(sql).all(...parametros),
    selectValue: (sql) => Object.values(db.prepare(sql).get())[0],
    transaction(operacao) {
      db.exec('BEGIN');
      try {
        const resultado = operacao();
        db.exec('COMMIT');
        return resultado;
      } catch (erro) {
        db.exec('ROLLBACK');
        throw erro;
      }
    },
  };
}

test('aplicarMigrations_QuandoBancoNovo_DeveCriarSchemaEConfiguracao', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco);
    assert.equal(banco.selectValue('PRAGMA application_id'), IDENTIFICADOR_BANCO);
    assert.equal(banco.selectValue('PRAGMA user_version'), 1);
    assert.equal(banco.selectValue('PRAGMA foreign_keys'), 1);
    assert.equal(banco.selectValue('SELECT meta_economia_porcentagem FROM configuracoes'), 10);
    assert.equal(banco.selectValue('PRAGMA integrity_check'), 'ok');
  } finally {
    banco.db.close();
  }
});

test('aplicarMigrations_QuandoReabrir_DevePreservarConfiguracao', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco);
    banco.exec('UPDATE configuracoes SET renda_mensal_centavos = 12345');
    aplicarMigrations(banco);
    assert.equal(banco.selectValue('SELECT renda_mensal_centavos FROM configuracoes'), 12345);
  } finally {
    banco.db.close();
  }
});

test('aplicarMigrations_QuandoBancoAlheio_DeveRejeitarSemAlterar', () => {
  const banco = criarBanco();
  try {
    banco.exec('CREATE TABLE outro (id INTEGER)');
    assert.throws(() => aplicarMigrations(banco), /não pertence/);
    assert.equal(banco.selectValue('PRAGMA application_id'), 0);
    assert.equal(banco.selectValue('PRAGMA user_version'), 0);
  } finally {
    banco.db.close();
  }
});

test('aplicarMigrations_QuandoVersaoFutura_DeveRejeitar', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco);
    banco.exec('PRAGMA user_version = 999');
    assert.throws(() => aplicarMigrations(banco), /mais recente/);
    assert.equal(banco.selectValue('PRAGMA user_version'), 999);
  } finally {
    banco.db.close();
  }
});

test('schema_QuandoCentavosInvalidos_DeveRejeitar', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco);
    const inserir = banco.db.prepare('INSERT INTO cartoes VALUES (?, ?, ?, ?)');
    assert.throws(() => inserir.run('a', 'Teste', 1.5, '#000'));
    assert.throws(() => inserir.run('b', 'Teste', -1, '#000'));
    assert.throws(() => inserir.run('c', 'Teste', 9007199254740992, '#000'));
    inserir.run('d', 'Teste', 1050, '#000');
    assert.equal(banco.selectValue('SELECT limite_centavos FROM cartoes'), 1050);
  } finally {
    banco.db.close();
  }
});

test('schema_QuandoFalhaEmTransacao_DeveReverterEscritas', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco);
    assert.throws(() => banco.transaction(() => {
      banco.exec("INSERT INTO cartoes VALUES ('a', 'Teste', 100, '#000')");
      banco.exec("INSERT INTO cartoes VALUES ('a', 'Duplicado', 200, '#000')");
    }));
    assert.equal(banco.selectValue('SELECT COUNT(*) FROM cartoes'), 0);
  } finally {
    banco.db.close();
  }
});

const moduloRestauracao = await build({
  entryPoints: ['src/app/core/persistence/sqlite/restauracao.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { validarBancoRestauracao, prepararRestauracao, restaurarRegistros, validarArquivoSqlite } = await import(
  'data:text/javascript;base64,' + Buffer.from(moduloRestauracao.outputFiles[0].contents).toString('base64')
);

test('restauracao_QuandoArquivoInvalido_DeveRejeitar', () => {
  assert.throws(() => validarArquivoSqlite(new ArrayBuffer(0)), /32 MiB/);
  assert.throws(() => validarArquivoSqlite(new ArrayBuffer(128)), /não é um banco/);
  const bytes = new Uint8Array(128);
  bytes.set(new TextEncoder().encode('SQLite format 3\0'));
  bytes[18] = 2; bytes[19] = 2;
  assert.throws(() => validarArquivoSqlite(bytes.buffer), /WAL/);
});

test('restauracao_QuandoIdentidadeVersaoOuSchemaInvalido_DeveRejeitar', () => {
  for (const [alteracao, erro] of [
    ['PRAGMA application_id = 0', /não pertence/],
    ['PRAGMA user_version = 99', /versão/],
    ['CREATE TABLE indevida (id INTEGER)', /schema/],
    ["DELETE FROM configuracoes", /configurações/],
    ["UPDATE configuracoes SET meta_economia_porcentagem = 101", /configurações/],
  ]) {
    const origem = criarBanco();
    const ativo = criarBanco();
    try {
      aplicarMigrations(origem); aplicarMigrations(ativo);
      origem.exec(alteracao);
      assert.throws(() => validarBancoRestauracao(origem, ativo), erro);
      assert.equal(ativo.selectValue('SELECT COUNT(*) FROM configuracoes'), 1);
    } finally {
      origem.db.close(); ativo.db.close();
    }
  }
});

test('restauracao_QuandoValida_DeveRestaurarDadosEQuandoFalharDeveReverter', () => {
  const origem = criarBanco();
  const ativo = criarBanco();
  try {
    aplicarMigrations(origem); aplicarMigrations(ativo);
    origem.exec("INSERT INTO cartoes VALUES ('novo', 'Fictício', 101, '#000')");
    origem.exec('UPDATE configuracoes SET renda_mensal_centavos = 12345');
    ativo.exec("INSERT INTO cartoes VALUES ('anterior', 'Fictício', 202, '#000')");
    validarBancoRestauracao(origem, ativo);
    const comandos = prepararRestauracao(origem);
    assert.throws(() => restaurarRegistros([...comandos, { sql: "INSERT INTO cartoes VALUES ('novo', 'Duplicado', 100, '#000')", parametros: [] }], ativo));
    assert.equal(ativo.selectValue('SELECT id FROM cartoes'), 'anterior');
    assert.equal(ativo.selectValue('SELECT renda_mensal_centavos FROM configuracoes'), 0);
    restaurarRegistros(comandos, ativo);
    assert.equal(ativo.selectValue('SELECT id FROM cartoes'), 'novo');
    assert.equal(ativo.selectValue('SELECT renda_mensal_centavos FROM configuracoes'), 12345);
  } finally {
    origem.db.close(); ativo.db.close();
  }
});

const moduloLimites = await build({
  entryPoints: ['src/app/core/persistence/sqlite/limites-financeiros.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { validarLimitesFinanceiros } = await import(
  'data:text/javascript;base64,' + Buffer.from(moduloLimites.outputFiles[0].contents).toString('base64')
);

test('limites_QuandoSomaExcederPrecisao_DeveReverterTransacao', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco);
    banco.exec("INSERT INTO transacoes VALUES ('1', 'Teste', 4503599627370495, '2026-01-01', 'despesa', 'Casa', 'PIX', NULL)");
    validarLimitesFinanceiros(banco);
    assert.throws(() => banco.transaction(() => {
      banco.exec("INSERT INTO transacoes VALUES ('2', 'Teste', 1, '2026-01-01', 'despesa', 'Casa', 'PIX', NULL)");
      validarLimitesFinanceiros(banco);
    }), /limite de precisão/);
    assert.equal(banco.selectValue('SELECT COUNT(*) FROM transacoes'), 1);
  } finally {
    banco.db.close();
  }
});
