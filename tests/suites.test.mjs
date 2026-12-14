import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { classificarSuites, descobrirSuites } from '../tools/testes/suites.mjs';

test('Suites_QuandoNovoTeste_DeveDescobrirSemDuplicarOsGates', () => {
  const atuais = descobrirSuites();
  const arquivos = Object.values(atuais).flat();
  assert.equal(new Set(arquivos).size, arquivos.length);
  for (const nome of readdirSync('tests').filter((nome) => /\.test\.(ts|mjs)$/.test(nome))) {
    assert.ok(arquivos.includes('tests/' + nome), 'Teste omitido: ' + nome);
  }
  const ampliadas = classificarSuites([
    ...arquivos,
    'tests/dominio/novo.test.ts',
    'tests/infra/novo.test.mjs',
    'tests/infra/novo.test.mjs',
  ]);
  assert.ok(ampliadas.unitariasTs.includes('tests/dominio/novo.test.ts'));
  assert.equal(
    ampliadas.infraestrutura.filter((nome) => nome === 'tests/infra/novo.test.mjs').length,
    1,
  );
  assert.ok(ampliadas.infraestrutura.includes('tests/suites.test.mjs'));
  assert.ok(!arquivos.includes('tests/sqlite.smoke.ts'));
  assert.throws(
    () => classificarSuites(arquivos.filter((nome) => nome !== 'tests/brain.test.mjs')),
    /ausente/,
  );
});
