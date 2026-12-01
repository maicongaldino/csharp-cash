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
    exec: (sql) => db.exec(sql),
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
