import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avaliarRollback, triarRollbackGit } from '../tools/publicacao/validar-rollback.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

const dados = {
  atual: 'a'.repeat(40),
  destino: 'b'.repeat(40),
  ancestral: true,
  commitsCriticos: [],
  sqliteAtual: '3.54.1',
  sqliteDestino: '3.54.1',
};
test('Rollback_QuandoSemMudancasCriticas_DeveExigirRevisaoManual', () => {
  assert.match(avaliarRollback(dados), /revisão manual/);
});
test('Rollback_QuandoPersistenciaOuVersaoSQLiteMudou_DeveBloquear', () => {
  for (const mudanca of [
    { commitsCriticos: ['alteração'] },
    { sqliteDestino: '3.50.0' },
    { sqliteAtual: null },
  ]) {
    assert.throws(() => avaliarRollback({ ...dados, ...mudanca }), /análise específica/);
  }
});
test('Rollback_QuandoDestinoNaoAncestral_DeveBloquear', () => {
  assert.throws(() => avaliarRollback({ ...dados, ancestral: false }), /ancestral/);
  assert.throws(() => avaliarRollback({ ...dados, destino: dados.atual }), /ancestral/);
});

test('Rollback_QuandoAlterarRepositoryOuReverterMudanca_DeveBloquearHistorico', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'cash-rollback-'));
  const git = (...args) => execFileSync('git', args, { cwd: pasta, encoding: 'utf8' }).trim();
  const gravar = (caminho, conteudo) => {
    const arquivo = join(pasta, caminho);
    mkdirSync(dirname(arquivo), { recursive: true });
    writeFileSync(arquivo, conteudo);
  };
  const commit = (mensagem) => {
    git('add', '.');
    git('commit', '-m', mensagem);
    return git('rev-parse', 'HEAD');
  };
  try {
    git('init', '-b', 'teste');
    git('config', 'user.name', 'Teste C#ASH');
    git('config', 'user.email', 'teste@example.invalid');
    git('config', 'commit.gpgsign', 'false');
    gravar('package.json', '{"version":"0.0.1"}');
    gravar(
      'package-lock.json',
      JSON.stringify({
        version: '0.0.1',
        packages: {
          '': { version: '0.0.1' },
          'node_modules/@sqlite.org/sqlite-wasm': {
            version: '3.54.1',
            integrity: 'sha512-ficticio',
          },
        },
      }),
    );
    const repo = 'src/app/core/repositories/transacao.repository.ts';
    gravar(repo, '// inicial\n');
    const anterior = commit('base ficticia');
    gravar('src/styles.css', '/* visual */\n');
    const visual = commit('estilo');
    assert.match(triarRollbackGit(visual, anterior, pasta), /revisão manual/);
    gravar(repo, '// alteracao\n');
    const critico = commit('alteracao');
    assert.throws(() => triarRollbackGit(critico, visual, pasta), /análise específica/);
    gravar(repo, '// inicial\n');
    const revertido = commit('reversao');
    assert.throws(() => triarRollbackGit(revertido, visual, pasta), /análise específica/);
    gravar('src/app/shared/utils/monetario.util.ts', '// alteração monetária\n');
    const monetario = commit('aritmetica monetaria');
    assert.throws(() => triarRollbackGit(monetario, revertido, pasta), /análise específica/);
    gravar('src/app/core/utils/fila-operacoes.ts', '// alteração na fila\n');
    const fila = commit('fila de operacoes');
    assert.throws(() => triarRollbackGit(fila, monetario, pasta), /análise específica/);
    gravar(
      'package-lock.json',
      JSON.stringify({
        version: '0.0.1',
        packages: {
          '': { version: '0.0.1' },
          'node_modules/@sqlite.org/sqlite-wasm': { version: '3.54.1', integrity: 'sha512-outro' },
        },
      }),
    );
    assert.throws(
      () => triarRollbackGit(commit('integridade diferente'), fila, pasta),
      /análise específica/,
    );
    assert.throws(() => triarRollbackGit(anterior, anterior, pasta), /distintos/);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
