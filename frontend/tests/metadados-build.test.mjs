import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  criarMetadadosBuild,
  criarMetadadosEnsaioLocal,
} from '../tools/publicacao/metadados-build.mjs';

const ambiente = {
  GITHUB_SHA: 'a'.repeat(40),
  GITHUB_RUN_ID: '12345',
  GITHUB_RUN_ATTEMPT: '2',
};
const data = new Date('2026-12-06T23:00:00.000Z');

test('Build_QuandoCI_DeveIdentificarExecucaoECommit', () => {
  assert.deepEqual(criarMetadadosBuild(ambiente, data), {
    commit: 'a'.repeat(40),
    execucao: '12345',
    tentativa: '2',
    compiladoEm: '2026-12-06T23:00:00.000Z',
  });
});

test('Build_QuandoLocal_DeveIdentificarAusenciaDeCI', () => {
  assert.deepEqual(criarMetadadosBuild({}, data), {
    commit: null,
    execucao: null,
    tentativa: null,
    compiladoEm: null,
  });
});

test('Build_QuandoCIIncompletaOuInvalida_DeveRejeitar', () => {
  for (const dados of [
    { GITHUB_SHA: ambiente.GITHUB_SHA },
    { ...ambiente, GITHUB_SHA: 'main' },
    { ...ambiente, GITHUB_RUN_ID: '0' },
    { ...ambiente, GITHUB_RUN_ATTEMPT: '1\nmalicioso' },
  ])
    assert.throws(() => criarMetadadosBuild(dados, data), /identidade/i);
});

test('Build_QuandoReceberSegredos_DeveIgnorarVariaveisExtras', () => {
  assert.deepEqual(
    criarMetadadosBuild({ ...ambiente, TOKEN: 'ficticio' }, data),
    criarMetadadosBuild(ambiente, data),
  );
});

test('Build_QuandoEnsaioLocal_DeveIdentificarCommitSemSimularCI', () => {
  assert.deepEqual(criarMetadadosEnsaioLocal(ambiente.GITHUB_SHA, data), {
    commit: 'a'.repeat(40),
    execucao: null,
    tentativa: null,
    compiladoEm: '2026-12-06T23:00:00.000Z',
  });
  assert.throws(() => criarMetadadosEnsaioLocal('main', data), /identidade/i);
});
