import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avaliarRollback } from '../tools/publicacao/validar-rollback.mjs';

const dados = { atual: 'a'.repeat(40), destino: 'b'.repeat(40), ancestral: true, commitsCriticos: [], sqliteAtual: '3.54.1', sqliteDestino: '3.54.1' };
test('Rollback_QuandoSemMudancasCriticas_DeveExigirRevisaoManual', () => {
  assert.match(avaliarRollback(dados), /revisão manual/);
});
test('Rollback_QuandoPersistenciaOuVersaoSQLiteMudou_DeveBloquear', () => {
  for (const mudanca of [{ commitsCriticos: ['alteração'] }, { sqliteDestino: '3.50.0' }, { sqliteAtual: null }]) {
    assert.throws(() => avaliarRollback({ ...dados, ...mudanca }), /análise específica/);
  }
});
test('Rollback_QuandoDestinoNaoAncestral_DeveBloquear', () => {
  assert.throws(() => avaliarRollback({ ...dados, ancestral: false }), /ancestral/);
  assert.throws(() => avaliarRollback({ ...dados, destino: dados.atual }), /ancestral/);
});
