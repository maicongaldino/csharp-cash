import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recursoSqliteSmoke } from '../tools/testes/recursos-sqlite-smoke.mjs';

test('Smoke_QuandoRecursoSqlitePermitido_DeveUsarCaminhoFixo', () => {
  assert.deepEqual(recursoSqliteSmoke('/sqlite/vendor/index.mjs'), {
    caminho: 'node_modules/@sqlite.org/sqlite-wasm/dist/index.mjs',
    tipo: 'application/javascript',
  });
  assert.deepEqual(recursoSqliteSmoke('/sqlite/vendor/sqlite3.wasm'), {
    caminho: 'node_modules/@sqlite.org/sqlite-wasm/dist/sqlite3.wasm',
    tipo: 'application/wasm',
  });
});

test('Smoke_QuandoRecursoNaoPermitido_DeveRejeitarSemResolverCaminho', () => {
  for (const url of [
    '/sqlite/vendor/..',
    '/sqlite/vendor/../package.json',
    '/sqlite/vendor/%2e%2e',
    '/sqlite/vendor/extra.js',
    '/sqlite/vendor/index.mjs?x=1',
    '/sqlite/vendor/index.mjs/extra',
    '/sqlite/vendor/',
    undefined,
  ]) {
    assert.equal(recursoSqliteSmoke(url), null);
  }
});
