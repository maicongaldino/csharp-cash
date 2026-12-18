import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/app/core/persistence/sqlite/migrations/migrations.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const { aplicarMigrations, IDENTIFICADOR_BANCO, VERSAO_BANCO } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

function criarBanco(caminho = ':memory:') {
  const db = new DatabaseSync(caminho);
  return {
    db,
    close: () => db.close(),
    exec: (comando) =>
      typeof comando === 'string' ? db.exec(comando) : db.prepare(comando.sql).run(...comando.bind),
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
    assert.equal(banco.selectValue('PRAGMA user_version'), VERSAO_BANCO);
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
    const inserir = banco.db.prepare(
      'INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES (?, ?, ?, ?)',
    );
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
    assert.throws(() =>
      banco.transaction(() => {
        banco.exec(
          "INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES ('a', 'Teste', 100, '#000')",
        );
        banco.exec(
          "INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES ('a', 'Duplicado', 200, '#000')",
        );
      }),
    );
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
const { validarBancoRestauracao, prepararRestauracao, restaurarRegistros, validarArquivoSqlite } =
  await import(
    'data:text/javascript;base64,' +
      Buffer.from(moduloRestauracao.outputFiles[0].contents).toString('base64')
  );

test('restauracao_QuandoArquivoInvalido_DeveRejeitar', () => {
  assert.throws(() => validarArquivoSqlite(new ArrayBuffer(0)), /32 MiB/);
  assert.throws(() => validarArquivoSqlite(new ArrayBuffer(128)), /não é um banco/);
  const bytes = new Uint8Array(128);
  bytes.set(new TextEncoder().encode('SQLite format 3\0'));
  bytes[18] = 2;
  bytes[19] = 2;
  assert.throws(() => validarArquivoSqlite(bytes.buffer), /WAL/);
});

test('restauracao_QuandoIdentidadeVersaoOuSchemaInvalido_DeveRejeitar', () => {
  for (const [alteracao, erro] of [
    ['PRAGMA application_id = 0', /não pertence/],
    ['PRAGMA user_version = 99', /versão/],
    ['CREATE TABLE indevida (id INTEGER)', /schema/],
    ['DELETE FROM configuracoes', /configurações/],
  ]) {
    const origem = criarBanco();
    const ativo = criarBanco();
    try {
      aplicarMigrations(origem);
      aplicarMigrations(ativo);
      origem.exec(alteracao);
      assert.throws(() => validarBancoRestauracao(origem, ativo), erro);
      assert.equal(ativo.selectValue('SELECT COUNT(*) FROM configuracoes'), 1);
    } finally {
      origem.db.close();
      ativo.db.close();
    }
  }
});

test('restauracao_QuandoValida_DeveRestaurarDadosEQuandoFalharDeveReverter', () => {
  const origem = criarBanco();
  const ativo = criarBanco();
  try {
    aplicarMigrations(origem);
    aplicarMigrations(ativo);
    origem.exec(
      "INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES ('novo', 'Fictício', 101, '#000')",
    );
    origem.exec('UPDATE configuracoes SET renda_mensal_centavos = 12345');
    ativo.exec(
      "INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES ('anterior', 'Fictício', 202, '#000')",
    );
    validarBancoRestauracao(origem, ativo);
    const comandos = prepararRestauracao(origem);
    assert.throws(() =>
      restaurarRegistros(
        [
          ...comandos,
          {
            sql: "INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES ('novo', 'Duplicado', 100, '#000')",
            parametros: [],
          },
        ],
        ativo,
      ),
    );
    assert.equal(ativo.selectValue('SELECT id FROM cartoes'), 'anterior');
    assert.equal(ativo.selectValue('SELECT renda_mensal_centavos FROM configuracoes'), 0);
    restaurarRegistros(comandos, ativo);
    assert.equal(ativo.selectValue('SELECT id FROM cartoes'), 'novo');
    assert.equal(ativo.selectValue('SELECT renda_mensal_centavos FROM configuracoes'), 12345);
  } finally {
    origem.db.close();
    ativo.db.close();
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
  'data:text/javascript;base64,' +
    Buffer.from(moduloLimites.outputFiles[0].contents).toString('base64')
);

test('limites_QuandoSomaExcederPrecisao_DeveReverterTransacao', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco);
    banco.exec(
      "INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES ('1', 'Teste', 4503599627370495, '2026-01-01', 'despesa', 'Casa', 'PIX', NULL)",
    );
    validarLimitesFinanceiros(banco);
    assert.throws(
      () =>
        banco.transaction(() => {
          banco.exec(
            "INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES ('2', 'Teste', 1, '2026-01-01', 'despesa', 'Casa', 'PIX', NULL)",
          );
          validarLimitesFinanceiros(banco);
        }),
      /limite de precisão/,
    );
    assert.equal(banco.selectValue('SELECT COUNT(*) FROM transacoes'), 1);
  } finally {
    banco.db.close();
  }
});

test('Migration2_QuandoBancoV1Valido_DeveExigirBackupEPreservarRegistros', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco, undefined, 1);
    banco.exec(
      "INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES ('t', 'Mercado', 1234, '2024-02-29', 'despesa', 'Casa', 'PIX', NULL)",
    );
    assert.throws(() => aplicarMigrations(banco), /cópia de segurança/);
    assert.equal(banco.selectValue('PRAGMA user_version'), 1);
    aplicarMigrations(banco, 1);
    assert.equal(banco.selectValue('PRAGMA user_version'), VERSAO_BANCO);
    assert.equal(banco.selectValue('SELECT valor_centavos FROM transacoes'), 1234);
    aplicarMigrations(banco);
  } finally {
    banco.close();
  }
});

test('Migration2_QuandoDadosLegadosInvalidosOuDuplicados_DeveReverterSemExcluir', () => {
  for (const sql of [
    "INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES ('t', '  ', 1234, '2026-02-30', 'despesa', 'Casa', 'PIX', NULL)",
    "INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES ('t', 'Conta', 1234, '2026-02-01', 'despesa', 'Casa', 'PIX', 'fixo'); INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES ('u', 'Conta', 1234, '2026-02-28', 'despesa', 'Casa', 'PIX', 'fixo')",
  ]) {
    const banco = criarBanco();
    try {
      aplicarMigrations(banco, undefined, 1);
      banco.exec(sql);
      const antes = banco.selectValue('SELECT COUNT(*) FROM transacoes');
      assert.throws(() => aplicarMigrations(banco, 1), /inválidos|duplicados/);
      assert.equal(banco.selectValue('PRAGMA user_version'), 1);
      assert.equal(banco.selectValue('SELECT COUNT(*) FROM transacoes'), antes);
      assert.equal(
        banco.selectValue(
          "SELECT COUNT(*) FROM sqlite_schema WHERE name = 'idx_transacoes_fixo_competencia'",
        ),
        0,
      );
    } finally {
      banco.close();
    }
  }
});

test('Schema2_QuandoEscritaInvalida_DeveRejeitarInsertEUpdate', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco);
    banco.exec('PRAGMA trusted_schema = OFF');
    const inserir = banco.db.prepare(
      'INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const [descricao, valor, data] of [
      [' ', 100, '2026-02-01'],
      ['\t\u00a0', 100, '2026-02-01'],
      ['Texto', 0, '2026-02-01'],
      ['Texto', 100, '2026-02-30'],
      ['Texto', 100, '2025-02-29'],
      ['Texto', 100, 'data'],
      ['x'.repeat(501), 100, '2026-02-01'],
    ])
      assert.throws(() => inserir.run('t', descricao, valor, data, 'despesa', 'Casa', 'PIX', null));
    inserir.run('t', 'Compra', 100, '2024-02-29', 'despesa', 'Casa', 'PIX', 'fixo');
    assert.throws(() => banco.exec("UPDATE transacoes SET data = '2026-02-30' WHERE id = 't'"));
    assert.throws(() =>
      banco.exec(
        "INSERT INTO gastos_fixos (id, descricao, valor_centavos, dia_vencimento, categoria, metodo_pagamento, vigente_ate) VALUES ('f','Conta',100,5,'Casa','PIX','2026-13')",
      ),
    );
    assert.throws(() => banco.exec('UPDATE configuracoes SET meta_economia_porcentagem = 101'));
    assert.equal(banco.selectValue('SELECT data FROM transacoes'), '2024-02-29');
  } finally {
    banco.close();
  }
});

test('Schema2_QuandoPagamentoRecorrenteNaMesmaCompetencia_DeveImpedirDuplicidade', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco);
    const inserir = banco.db.prepare(
      'INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    inserir.run('a', 'Conta', 100, '2026-01-01', 'despesa', 'Casa', 'PIX', 'fixo');
    assert.throws(
      () => inserir.run('b', 'Conta', 100, '2026-01-31', 'despesa', 'Casa', 'PIX', 'fixo'),
      /UNIQUE/,
    );
    inserir.run('b', 'Conta', 100, '2026-02-01', 'despesa', 'Casa', 'PIX', 'fixo');
    assert.throws(
      () => banco.exec("UPDATE transacoes SET data = '2026-01-15' WHERE id = 'b'"),
      /UNIQUE/,
    );
    inserir.run('c', 'Compra', 100, '2026-01-01', 'despesa', 'Casa', 'PIX', null);
    inserir.run('d', 'Compra', 100, '2026-01-01', 'despesa', 'Casa', 'PIX', null);
  } finally {
    banco.close();
  }
});

test('Restauracao_QuandoBackupV1Conhecido_DeveMigrarCopiaEManterAtivoAteConfirmacao', () => {
  const origem = criarBanco();
  const ativo = criarBanco();
  try {
    aplicarMigrations(origem, undefined, 1);
    aplicarMigrations(ativo);
    origem.exec(
      "INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES ('antigo', 'Cartão antigo', 100, '#000')",
    );
    validarBancoRestauracao(origem, ativo, criarBanco);
    assert.equal(origem.selectValue('PRAGMA user_version'), VERSAO_BANCO);
    assert.equal(ativo.selectValue('SELECT COUNT(*) FROM cartoes'), 0);
    assert.equal(origem.selectValue('PRAGMA query_only'), 1);
    restaurarRegistros(prepararRestauracao(origem), ativo);
    assert.equal(ativo.selectValue('SELECT id FROM cartoes'), 'antigo');
  } finally {
    origem.close();
    ativo.close();
  }
});

test('Restauracao_QuandoBackupV1ComSchemaExtraOuDadosInvalidos_DeveRejeitarSemTocarNoAtivo', () => {
  for (const sql of [
    'CREATE TABLE indevida (id INTEGER)',
    "INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES ('t', 'Conta', 100, '2026-02-30', 'despesa', 'Casa', 'PIX', NULL)",
  ]) {
    const origem = criarBanco();
    const ativo = criarBanco();
    try {
      aplicarMigrations(origem, undefined, 1);
      aplicarMigrations(ativo);
      ativo.exec('UPDATE configuracoes SET renda_mensal_centavos = 12345');
      origem.exec(sql);
      assert.throws(() => validarBancoRestauracao(origem, ativo, criarBanco), /schema|inválidos/);
      assert.equal(origem.selectValue('PRAGMA user_version'), 1);
      assert.equal(ativo.selectValue('SELECT renda_mensal_centavos FROM configuracoes'), 12345);
    } finally {
      origem.close();
      ativo.close();
    }
  }
});

test('Limites_QuandoSomaDeCartoesExcederPrecisao_DeveRejeitar', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco);
    banco.exec(
      "INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES ('a', 'Cartão A', 4503599627370495, '#000')",
    );
    validarLimitesFinanceiros(banco);
    assert.throws(
      () =>
        banco.transaction(() => {
          banco.exec(
            "INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES ('b', 'Cartão B', 1, '#000')",
          );
          validarLimitesFinanceiros(banco);
        }),
      /limite de precisão/,
    );
    assert.equal(banco.selectValue('SELECT COUNT(*) FROM cartoes'), 1);
  } finally {
    banco.close();
  }
});

test('Migration3_QuandoBancoV2_DevePreservarCartaoEVigenciaDesconhecida', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco, undefined, 2);
    banco.exec(
      "INSERT INTO cartoes (id,nome,limite_centavos,cor) VALUES ('c','Cartão antigo',100,'#000')",
    );
    banco.exec(
      "INSERT INTO gastos_fixos (id,descricao,valor_centavos,dia_vencimento,categoria,metodo_pagamento,vigente_ate) VALUES ('f','Conta antiga',100,5,'Casa','c','2025-12')",
    );
    banco.exec(
      "INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES ('t','Conta antiga',100,'2025-12-05','despesa','Casa','c','f')",
    );
    assert.throws(() => aplicarMigrations(banco), /cópia de segurança/);
    aplicarMigrations(banco, 2);
    assert.equal(banco.selectValue('PRAGMA user_version'), VERSAO_BANCO);
    assert.equal(banco.selectValue('SELECT arquivado FROM cartoes'), 0);
    assert.equal(banco.selectValue('SELECT vigente_desde FROM gastos_fixos'), null);
    banco.exec("UPDATE cartoes SET arquivado = 1 WHERE id = 'c'");
    assert.equal(banco.selectValue("SELECT nome FROM cartoes WHERE id = 'c'"), 'Cartão antigo');
    assert.equal(banco.selectValue('SELECT metodo_pagamento FROM transacoes'), 'c');
    assert.equal(banco.selectValue('SELECT metodo_pagamento FROM gastos_fixos'), 'c');
    assert.throws(() => banco.exec('UPDATE cartoes SET arquivado = 2'), /CHECK/);
    assert.throws(() => banco.exec("UPDATE gastos_fixos SET vigente_desde = '2026-01'"), /CHECK/);
    assert.throws(() => banco.exec("UPDATE gastos_fixos SET vigente_desde = '2025-13'"), /CHECK/);
    banco.exec("UPDATE gastos_fixos SET vigente_desde = '2025-11'");
    assert.throws(() => banco.exec("UPDATE gastos_fixos SET vigente_ate = '2025-10'"), /CHECK/);
    banco.exec("UPDATE cartoes SET arquivado = 0 WHERE id = 'c'");
    assert.equal(banco.selectValue('SELECT arquivado FROM cartoes'), 0);
  } finally {
    banco.close();
  }
});

test('Restauracao_QuandoBackupV2OuV3_DevePreservarEstadoEInicioConhecido', () => {
  for (const versao of [2, 3, 4, 5, VERSAO_BANCO]) {
    const origem = criarBanco();
    const ativo = criarBanco();
    try {
      aplicarMigrations(origem, undefined, versao);
      aplicarMigrations(ativo);
      origem.exec(
        "INSERT INTO cartoes (id,nome,limite_centavos,cor) VALUES ('c','Cartão',100,'#000')",
      );
      origem.exec(
        "INSERT INTO gastos_fixos (id,descricao,valor_centavos,dia_vencimento,categoria,metodo_pagamento,vigente_ate) VALUES ('f','Conta',100,5,'Casa','c','2026-12')",
      );
      if (versao >= 3) {
        origem.exec(
          "UPDATE cartoes SET arquivado = 1; UPDATE gastos_fixos SET vigente_desde = '2026-01'",
        );
      }
      validarBancoRestauracao(origem, ativo, criarBanco);
      restaurarRegistros(prepararRestauracao(origem), ativo);
      assert.equal(ativo.selectValue('SELECT arquivado FROM cartoes'), versao >= 3 ? 1 : 0);
      assert.equal(
        ativo.selectValue('SELECT vigente_desde FROM gastos_fixos'),
        versao >= 3 ? '2026-01' : null,
      );
      assert.equal(ativo.selectValue('SELECT metodo_pagamento FROM gastos_fixos'), 'c');
    } finally {
      origem.close();
      ativo.close();
    }
  }
});

test('Migration4_QuandoBancoV3_DevePreservarDataLegadaECompetenciaImplicita', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco, undefined, 3);
    banco.exec(
      "INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES ('a','Conta antiga',100,'2026-01-05','despesa','Casa','PIX','fixo')",
    );
    assert.throws(() => aplicarMigrations(banco), /cópia de segurança/);
    aplicarMigrations(banco, 3);
    assert.equal(banco.selectValue('SELECT data FROM transacoes'), '2026-01-05');
    assert.equal(banco.selectValue('SELECT competencia_fixo FROM transacoes'), null);
    assert.throws(
      () =>
        banco.exec(
          "INSERT INTO transacoes (id,descricao,valor_centavos,data,tipo,categoria,metodo_pagamento,origem_fixo_id,competencia_fixo) VALUES ('b','Conta',100,'2026-02-10','despesa','Casa','PIX','fixo','2026-01')",
        ),
      /UNIQUE/,
    );
  } finally {
    banco.close();
  }
});

test('Schema4_QuandoPagamentosEmAtraso_DeveDistinguirCompetenciasEValidarRestauracao', () => {
  const origem = criarBanco();
  const ativo = criarBanco();
  try {
    aplicarMigrations(origem);
    aplicarMigrations(ativo);
    const inserir = origem.db.prepare(
      'INSERT INTO transacoes (id,descricao,valor_centavos,data,tipo,categoria,metodo_pagamento,origem_fixo_id,competencia_fixo) VALUES (?,?,?,?,?,?,?,?,?)',
    );
    inserir.run('a', 'Conta', 100, '2026-03-05', 'despesa', 'Casa', 'PIX', 'fixo', '2026-01');
    inserir.run('b', 'Conta', 100, '2026-03-05', 'despesa', 'Casa', 'PIX', 'fixo', '2026-02');
    assert.throws(
      () =>
        inserir.run('c', 'Conta', 100, '2026-04-05', 'despesa', 'Casa', 'PIX', 'fixo', '2026-01'),
      /UNIQUE/,
    );
    assert.throws(
      () =>
        inserir.run('c', 'Conta', 100, '2026-04-05', 'despesa', 'Casa', 'PIX', 'fixo', '2026-13'),
      /CHECK/,
    );
    assert.throws(
      () => inserir.run('c', 'Conta', 100, '2026-04-05', 'despesa', 'Casa', 'PIX', null, '2026-01'),
      /CHECK/,
    );
    validarBancoRestauracao(origem, ativo, criarBanco);
    restaurarRegistros(prepararRestauracao(origem), ativo);
    assert.deepEqual(
      ativo.db
        .prepare('SELECT data, competencia_fixo FROM transacoes ORDER BY id')
        .all()
        .map((linha) => [linha.data, linha.competencia_fixo]),
      [
        ['2026-03-05', '2026-01'],
        ['2026-03-05', '2026-02'],
      ],
    );
  } finally {
    origem.close();
    ativo.close();
  }
});

test('Migration5_QuandoLegado_DeveCriarHistoricoVazioSemAlterarDados', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco, undefined, 4);
    banco.exec(
      "INSERT INTO gastos_fixos (id,descricao,valor_centavos,dia_vencimento,categoria,metodo_pagamento) VALUES ('f','Conta',100,5,'Casa','PIX')",
    );
    assert.throws(() => aplicarMigrations(banco), /cópia de segurança/);
    aplicarMigrations(banco, 4);
    assert.equal(banco.selectValue('SELECT COUNT(*) FROM gastos_fixos_historico'), 0);
    assert.equal(banco.selectValue('SELECT vigente_desde FROM gastos_fixos'), null);
    assert.equal(banco.selectValue('SELECT valor_centavos FROM gastos_fixos'), 100);
  } finally {
    banco.close();
  }
});

test('Schema5_QuandoVersoesSobrepostas_DeveRejeitarERestaurarHistoricoValido', () => {
  const origem = criarBanco();
  const ativo = criarBanco();
  try {
    aplicarMigrations(origem);
    aplicarMigrations(ativo);
    origem.exec(
      "INSERT INTO gastos_fixos (id,descricao,valor_centavos,dia_vencimento,categoria,metodo_pagamento,vigente_desde) VALUES ('f','Conta',150,15,'Casa','PIX','2026-04')",
    );
    const inserir = origem.db.prepare(
      'INSERT INTO gastos_fixos_historico (fixo_id,descricao,valor_centavos,dia_vencimento,categoria,metodo_pagamento,vigente_ate,vigente_desde) VALUES (?,?,?,?,?,?,?,?)',
    );
    inserir.run('f', 'Conta antiga', 100, 5, 'Casa', 'PIX', '2026-03', null);
    assert.throws(
      () => inserir.run('f', 'Conta antiga', 100, 5, 'Casa', 'PIX', '2026-04', '2026-03'),
      /Sobreposição/,
    );
    assert.throws(
      () => inserir.run('f', 'Conta antiga', 100, 5, 'Casa', 'PIX', '2026-02', '2026-01'),
      /Sobreposição/,
    );
    assert.throws(
      () => origem.exec("UPDATE gastos_fixos SET vigente_desde = '2026-03' WHERE id = 'f'"),
      /Sobreposição/,
    );
    assert.throws(() => inserir.run('f', 'Conta antiga', 0, 5, 'Casa', 'PIX', '2026-02', null));
    validarBancoRestauracao(origem, ativo, criarBanco);
    restaurarRegistros(prepararRestauracao(origem), ativo);
    assert.equal(ativo.selectValue('SELECT valor_centavos FROM gastos_fixos'), 150);
    assert.equal(ativo.selectValue('SELECT valor_centavos FROM gastos_fixos_historico'), 100);
    assert.equal(ativo.selectValue('SELECT vigente_desde FROM gastos_fixos_historico'), null);
    assert.equal(ativo.selectValue('PRAGMA integrity_check'), 'ok');
    // Restaurar novamente também deve substituir versões, não duplicá-las.
    restaurarRegistros(prepararRestauracao(origem), ativo);
    assert.equal(ativo.selectValue('SELECT COUNT(*) FROM gastos_fixos_historico'), 1);
  } finally {
    origem.close();
    ativo.close();
  }
});

test('Migration6_QuandoBancoV5_DevePreservarValoresEAdicionarNomeVazio', () => {
  const banco = criarBanco();
  try {
    aplicarMigrations(banco, undefined, 5);
    banco.exec('UPDATE configuracoes SET objetivo_financeiro_centavos = 12345');
    assert.throws(() => aplicarMigrations(banco), /cópia de segurança/);
    aplicarMigrations(banco, 5);
    assert.equal(banco.selectValue('PRAGMA user_version'), 6);
    assert.equal(
      banco.selectValue('SELECT objetivo_financeiro_centavos FROM configuracoes'),
      12345,
    );
    assert.equal(banco.selectValue('SELECT nome_objetivo_financeiro FROM configuracoes'), '');
    const atualizar = banco.db.prepare('UPDATE configuracoes SET nome_objetivo_financeiro = ?');
    for (const nome of ['Minha R3', 'Casa 🏡', 'a'.repeat(80), '']) atualizar.run(nome);
    for (const nome of ['a'.repeat(81), ' nome', 'nome ', 'a\u0000b', 'a\tb', 'a\u007fb']) {
      assert.throws(() => atualizar.run(nome));
    }
  } finally {
    banco.close();
  }
});

test('restauracao_QuandoObjetivoNomeado_DevePreservarNomeEValor', () => {
  const origem = criarBanco();
  const ativo = criarBanco();
  try {
    aplicarMigrations(origem);
    aplicarMigrations(ativo);
    origem.db
      .prepare(
        'UPDATE configuracoes SET nome_objetivo_financeiro = ?, objetivo_financeiro_centavos = ?',
      )
      .run('Minha R3', 9999);
    validarBancoRestauracao(origem, ativo);
    restaurarRegistros(prepararRestauracao(origem), ativo);
    assert.equal(
      ativo.selectValue('SELECT nome_objetivo_financeiro FROM configuracoes'),
      'Minha R3',
    );
    assert.equal(ativo.selectValue('SELECT objetivo_financeiro_centavos FROM configuracoes'), 9999);
  } finally {
    origem.close();
    ativo.close();
  }
});

test('Migration6_QuandoRollbackDiretoForIncompativel_DevePreservarCopiasEDadosNovos', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'cash-migration6-'));
  const caminhoV5 = join(pasta, 'antes.db');
  const caminhoV6 = join(pasta, 'depois.db');
  const caminhoCopia = join(pasta, 'recuperacao.db');
  const ativo = criarBanco();
  const recuperado = criarBanco();
  try {
    aplicarMigrations(ativo, undefined, 5);
    ativo.exec('UPDATE configuracoes SET objetivo_financeiro_centavos = 1000000');
    ativo.exec(
      "INSERT INTO transacoes (id,descricao,valor_centavos,data,tipo,categoria,metodo_pagamento) VALUES ('a','Antes',1234,'2026-12-01','despesa','Casa','PIX')",
    );
    ativo.db.prepare('VACUUM INTO ?').run(caminhoV5);
    const antes = readFileSync(caminhoV5);
    assert.throws(() => aplicarMigrations(ativo), /cópia de segurança/);
    aplicarMigrations(ativo, 5);
    ativo.exec("UPDATE configuracoes SET nome_objetivo_financeiro = 'Minha R3'");
    ativo.exec(
      "INSERT INTO transacoes (id,descricao,valor_centavos,data,tipo,categoria,metodo_pagamento) VALUES ('b','Depois',5678,'2026-12-02','despesa','Casa','PIX')",
    );

    const conferir = (banco) => {
      assert.equal(banco.selectValue('PRAGMA user_version'), 6);
      assert.equal(banco.selectValue('PRAGMA integrity_check'), 'ok');
      assert.equal(
        banco.selectValue('SELECT nome_objetivo_financeiro FROM configuracoes'),
        'Minha R3',
      );
      assert.equal(
        banco.selectValue('SELECT objetivo_financeiro_centavos FROM configuracoes'),
        1000000,
      );
      assert.deepEqual(
        banco.db
          .prepare('SELECT valor_centavos FROM transacoes ORDER BY id')
          .all()
          .map((linha) => linha.valor_centavos),
        [1234, 5678],
      );
    };

    // O limite de versão 5 representa o contrato de abertura do ancestral.
    assert.throws(() => aplicarMigrations(ativo, undefined, 5), /mais recente/);
    conferir(ativo);
    ativo.db.prepare('VACUUM INTO ?').run(caminhoV6);
    const depois = readFileSync(caminhoV6);

    // Recuperação em uma base nova compatível com v6, sem tocar no snapshot.
    copyFileSync(caminhoV6, caminhoCopia);
    const copia = criarBanco(caminhoCopia);
    try {
      aplicarMigrations(recuperado);
      validarBancoRestauracao(copia, recuperado);
      restaurarRegistros(prepararRestauracao(copia), recuperado);
      conferir(recuperado);
    } finally {
      copia.close();
    }

    const anterior = new DatabaseSync(caminhoV5, { readOnly: true });
    try {
      assert.equal(anterior.prepare('PRAGMA user_version').get().user_version, 5);
      assert.equal(anterior.prepare('SELECT COUNT(*) AS total FROM transacoes').get().total, 1);
    } finally {
      anterior.close();
    }
    assert.deepEqual(readFileSync(caminhoV5), antes);
    assert.deepEqual(readFileSync(caminhoV6), depois);
    conferir(ativo);
  } finally {
    ativo.close();
    recuperado.close();
    rmSync(pasta, { recursive: true, force: true });
  }
});
