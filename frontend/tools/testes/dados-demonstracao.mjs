import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { open } from 'node:fs/promises';

/** Gera exclusivamente um banco fictício novo dentro do perfil descartável. */
export async function criarBancoDemonstracao(perfil, totalBenchmark = null, comHistorico = false) {
  if (comHistorico && totalBenchmark !== null) {
    throw new Error('A demonstração histórica não é um benchmark.');
  }
  if (totalBenchmark !== null && ![1000, 10000, 50000, 100000].includes(totalBenchmark)) {
    throw new Error('Volume inválido para o benchmark fictício.');
  }
  const { outputFiles } = await build({
    absWorkingDir: import.meta.dirname + '/../..',
    entryPoints: ['src/app/core/persistence/sqlite/migrations/migrations.ts'],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
  });
  const { aplicarMigrations } = await import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
  );
  const caminho = join(
    perfil,
    comHistorico ? 'demonstracao-historico.db' : 'demonstracao-ficticia.db',
  );
  // Criação exclusiva: nunca abrir um arquivo de banco preexistente.
  const arquivo = await open(caminho, 'wx', 0o600);
  await arquivo.close();
  const db = new DatabaseSync(caminho);
  try {
    aplicarMigrations({
      exec: (comando) =>
        typeof comando === 'string'
          ? db.exec(comando)
          : db.prepare(comando.sql).run(...comando.bind),
      selectValue: (sql) => Object.values(db.prepare(sql).get())[0],
      selectObjects: (sql, parametros) => db.prepare(sql).all(...parametros),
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
    });
    const agora = new Date();
    const mes = String(agora.getMonth() + 1).padStart(2, '0');
    const data = (dia) =>
      `${agora.getFullYear()}-${mes}-${String(Math.min(dia, agora.getDate())).padStart(2, '0')}`;
    db.exec('BEGIN');
    db.prepare(
      'UPDATE configuracoes SET renda_mensal_centavos = ?, meta_economia_porcentagem = ?, dinheiro_guardado_centavos = ?, objetivo_financeiro_centavos = ?',
    ).run(620000, 20, 350000, 1500000);
    const cartao = db.prepare(
      'INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES (?, ?, ?, ?)',
    );
    cartao.run('demo-cartao-1', 'Cartão exemplo', 450000, '#7c3aed');
    cartao.run('demo-cartao-2', 'Cartão viagens', 250000, '#2563eb');
    const fixo = db.prepare(
      'INSERT INTO gastos_fixos (id, descricao, valor_centavos, dia_vencimento, categoria, metodo_pagamento, vigente_ate) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    fixo.run('demo-fixo-1', 'Moradia exemplo', 145000, 5, 'Casa', 'PIX', null);
    fixo.run('demo-fixo-2', 'Internet exemplo', 10990, 15, 'Casa', 'PIX', null);
    const transacao = db.prepare(
      'INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (const [id, descricao, valor, dia, categoria] of [
      ['1', 'Mercado exemplo', 28570, 2, 'Alimentação'],
      ['2', 'Transporte exemplo', 8500, 4, 'Transporte'],
      ['3', 'Cinema exemplo', 6200, 8, 'Lazer'],
      ['4', 'Farmácia exemplo', 4890, 10, 'Saúde'],
    ]) {
      transacao.run(
        'demo-transacao-' + id,
        descricao,
        valor,
        data(dia),
        'despesa',
        categoria,
        id === '2' ? 'demo-cartao-2' : 'PIX',
        null,
      );
    }
    transacao.run(
      'demo-transacao-5',
      'Renda extra exemplo',
      35000,
      data(1),
      'receita',
      'Outros',
      'PIX',
      null,
    );
    if (comHistorico) {
      db.prepare('UPDATE configuracoes SET nome_objetivo_financeiro = ?').run(
        'Minha próxima conquista: realizar o sonho de uma Yamaha R3',
      );
      const despesas = [
        [2, 'Moradia', 145000, 'Casa'],
        [4, 'Mercado', 28400, 'Alimentação'],
        [6, 'Combustível', 13500, 'Transporte'],
        [8, 'Restaurante', 9800, 'Alimentação'],
        [10, 'Farmácia', 6200, 'Saúde'],
        [12, 'Mercado', 21800, 'Alimentação'],
        [14, 'Cinema', 7500, 'Lazer'],
        [15, 'Internet', 10990, 'Casa'],
        [18, 'Combustível', 12000, 'Transporte'],
        [21, 'Mercado', 24600, 'Alimentação'],
        [24, 'Passeio', 16500, 'Lazer'],
        [27, 'Compras', 12600, 'Outros'],
      ];
      for (let atraso = 5; atraso >= 0; atraso--) {
        const referencia = new Date(agora.getFullYear(), agora.getMonth() - atraso, 1);
        const competencia =
          referencia.getFullYear() + '-' + String(referencia.getMonth() + 1).padStart(2, '0');
        const dataHistorica = (dia) =>
          competencia +
          '-' +
          String(atraso === 0 ? Math.min(dia, agora.getDate()) : dia).padStart(2, '0');
        transacao.run(
          'demo-historico-renda-' + atraso,
          'Receita mensal fictícia',
          620000 - atraso * 12000,
          dataHistorica(1),
          'receita',
          'Outros',
          'PIX',
          null,
        );
        for (const [indice, [dia, descricao, valor, categoria]] of despesas.entries()) {
          transacao.run(
            'demo-historico-' + atraso + '-' + indice,
            descricao + ' fictício',
            valor + ((atraso + indice) % 5) * 1500,
            dataHistorica(dia),
            'despesa',
            categoria,
            'PIX',
            null,
          );
        }
      }
    }
    if (totalBenchmark !== null) {
      db.exec('DELETE FROM transacoes');
      // Mesma distribuição, centavos e descrições do benchmark WASM.
      db.prepare(
        `WITH RECURSIVE numeros(i) AS (
        SELECT 1 UNION ALL SELECT i+1 FROM numeros WHERE i < ?
      ) INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento)
      SELECT 'bench-'||i, 'Registro fictício '||i, 1234, date('2024-01-01','+'||(i%800)||' days'),
      'despesa', 'Casa', 'PIX' FROM numeros`,
      ).run(totalBenchmark);
    }
    db.exec('COMMIT');
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(
      db.prepare('SELECT COUNT(*) AS total FROM transacoes').get().total,
      totalBenchmark ?? (comHistorico ? 83 : 5),
    );
  } finally {
    db.close();
  }
  return caminho;
}
