import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decidirHomologacao,
  ramoRelease,
  validarBaseline,
} from '../tools/publicacao/fluxo-release.mjs';

test('Release_QuandoAtiva_DeveReservarHomologacao', () => {
  const dados = { ramos: ['develop', 'master', 'release/v1.2.0'], masterPublicado: true };
  assert.equal(decidirHomologacao({ ...dados, ramo: 'develop' }), false);
  assert.equal(decidirHomologacao({ ...dados, ramo: 'release/v1.2.0' }), true);
  assert.equal(decidirHomologacao({ ...dados, ramo: 'release/v1.3.0' }), false);
  assert.equal(decidirHomologacao({ ...dados, ramo: 'develop', ramos: [] }), true);
  assert.equal(
    decidirHomologacao({ ...dados, ramo: 'develop', ramos: [], masterPublicado: false }),
    false,
  );
});

test('Release_QuandoReservaAmbiguaOuNomeInvalido_DeveBloquear', () => {
  for (const ramo of ['release/v01.2.0', 'release/v1.2', 'release/teste', 'hotfix/v1.2.1']) {
    assert.equal(ramoRelease(ramo), false);
  }
  assert.throws(
    () =>
      decidirHomologacao({
        ramo: 'develop',
        ramos: ['release/v1.2.0', 'release/v1.3.0'],
        masterPublicado: true,
      }),
    /ambígua/,
  );
  assert.throws(
    () =>
      decidirHomologacao({
        ramo: 'develop',
        ramos: ['release/teste'],
        masterPublicado: true,
      }),
    /ambígua/,
  );
});

test('Release_QuandoMergeAnteriorPreservaArvore_DeveUsarOrigemAncestral', () => {
  const master = 'a'.repeat(40);
  const origem = 'b'.repeat(40);
  const arvore = 'c'.repeat(40);
  const dados = {
    master,
    tag: master,
    pais: ['d'.repeat(40), origem],
    ancestral: false,
    arvoreMaster: arvore,
    arvoreOrigem: arvore,
  };
  assert.equal(validarBaseline(dados), origem);
  assert.equal(validarBaseline({ ...dados, ancestral: true }), master);
  assert.throws(() => validarBaseline({ ...dados, tag: origem }), /publicada/);
  assert.throws(() => validarBaseline({ ...dados, arvoreOrigem: origem }), /origem/i);
  assert.throws(() => validarBaseline({ ...dados, pais: [origem] }), /origem/i);
});

test('Release_QuandoDevelopAindaNaoSincronizada_DeveManterReserva', () => {
  const dados = { ramo: 'develop', ramos: [], masterPublicado: true, versaoMaster: '1.2.0' };
  assert.equal(decidirHomologacao({ ...dados, versaoLocal: '1.1.0' }), false);
  assert.equal(decidirHomologacao({ ...dados, versaoLocal: '1.2.0' }), true);
});
