import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { open } from 'node:fs/promises';

/** Gera exclusivamente um banco fictício novo dentro do perfil descartável. */
export async function criarBancoDemonstracao(perfil) {
  const { outputFiles } = await build({
    entryPoints: ['src/app/core/persistence/sqlite/migrations/migrations.ts'],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
  });
  const { aplicarMigrations } = await import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
  );
  const caminho = join(perfil, 'demonstracao-ficticia.db');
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
    const data = (dia) => `${agora.getFullYear()}-${mes}-${String(Math.min(dia, agora.getDate())).padStart(2, '0')}`;
    db.exec('BEGIN');
    db.prepare('UPDATE configuracoes SET renda_mensal_centavos = ?, meta_economia_porcentagem = ?, dinheiro_guardado_centavos = ?, objetivo_financeiro_centavos = ?').run(620000, 20, 350000, 1500000);
    const cartao = db.prepare('INSERT INTO cartoes (id, nome, limite_centavos, cor) VALUES (?, ?, ?, ?)');
    cartao.run('demo-cartao-1', 'Cartão exemplo', 450000, '#7c3aed');
    cartao.run('demo-cartao-2', 'Cartão viagens', 250000, '#2563eb');
    const fixo = db.prepare('INSERT INTO gastos_fixos (id, descricao, valor_centavos, dia_vencimento, categoria, metodo_pagamento, vigente_ate) VALUES (?, ?, ?, ?, ?, ?, ?)');
    fixo.run('demo-fixo-1', 'Moradia exemplo', 145000, 5, 'Casa', 'PIX', null);
    fixo.run('demo-fixo-2', 'Internet exemplo', 10990, 15, 'Casa', 'PIX', null);
    const transacao = db.prepare('INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    for (const [id, descricao, valor, dia, categoria] of [
      ['1', 'Mercado exemplo', 28570, 2, 'Alimentação'],
      ['2', 'Transporte exemplo', 8500, 4, 'Transporte'],
      ['3', 'Cinema exemplo', 6200, 8, 'Lazer'],
      ['4', 'Farmácia exemplo', 4890, 10, 'Saúde'],
    ]) {
      transacao.run('demo-transacao-' + id, descricao, valor, data(dia), 'despesa', categoria, id === '2' ? 'demo-cartao-2' : 'PIX', null);
    }
    transacao.run('demo-transacao-5', 'Renda extra exemplo', 35000, data(1), 'receita', 'Outros', 'PIX', null);
    db.exec('COMMIT');
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(db.prepare('SELECT COUNT(*) AS total FROM transacoes').get().total, 5);
  } finally {
    db.close();
  }
  return caminho;
}
