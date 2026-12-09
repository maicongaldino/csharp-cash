import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarRetornoRollback } from '../tools/testes/retorno-rollback.mjs';

function candidato(commit, data, hash) {
  return {
    identidade: { commit, compiladoEm: data },
    manifesto: { hashTable: { '/main-ficticio.js': hash } },
  };
}

const atual = candidato('a'.repeat(40), '2026-12-07T12:00:00Z', 'atual');
const anterior = candidato('b'.repeat(40), '2026-12-06T12:00:00Z', 'anterior');
const retorno = candidato(atual.identidade.commit, '2026-12-07T13:00:00Z', 'retorno');

test('Rollback permite retorno por nova compilação do mesmo SHA', () => {
  assert.doesNotThrow(() => validarRetornoRollback(atual, anterior, retorno));
});

test('Rollback rejeita retorno não identificável ou sem JavaScript novo', () => {
  assert.throws(() => validarRetornoRollback(atual, null, retorno));
  assert.throws(() => validarRetornoRollback(atual, anterior, atual));
  assert.throws(() => validarRetornoRollback(atual, anterior, anterior));
  assert.throws(() => validarRetornoRollback(atual, anterior, { ...retorno, manifesto: atual.manifesto }));
  assert.throws(() => validarRetornoRollback(atual, anterior, { ...retorno, manifesto: anterior.manifesto }));
  assert.throws(() => validarRetornoRollback(atual, anterior, {
    ...retorno,
    manifesto: { hashTable: { ...atual.manifesto.hashTable, '/metadados-build.json': 'novo' } },
  }));
});
