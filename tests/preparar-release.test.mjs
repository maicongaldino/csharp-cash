import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepararRelease } from '../tools/publicacao/preparar-release.mjs';

function dados(alteracoes = {}) {
  return {
    pacote: { name: 'cash', version: '0.1.0', dependencies: { exemplo: '1.0.0' } },
    lock: {
      name: 'cash',
      version: '0.1.0',
      packages: { '': { version: '0.1.0' }, 'node_modules/exemplo': { version: '1.0.0' } },
    },
    versaoBase: '0.1.0',
    mensagens: ['✨ feat(ui): criar tela', '🐛 fix(ui): corrigir tela'],
    data: '2026-12-06',
    ...alteracoes,
  };
}

test('Release_QuandoIncrementoAutomatico_DeveSincronizarManifestosSemAlterarDependencias', () => {
  const entrada = dados();
  const resultado = prepararRelease(entrada);
  assert.equal(resultado.versao, '0.2.0');
  assert.equal(resultado.pacote.version, resultado.lock.version);
  assert.equal(resultado.lock.packages[''].version, resultado.versao);
  assert.deepEqual(
    resultado.lock.packages['node_modules/exemplo'],
    entrada.lock.packages['node_modules/exemplo'],
  );
  assert.equal(entrada.pacote.version, '0.1.0');
  assert.match(resultado.changelog, /## v0\.2\.0/);
});

test('Release_QuandoIncrementoManual_DevePermitirRevisaoDeCommitsLegados', () => {
  const resultado = prepararRelease(
    dados({ mensagens: ['Histórico legado'], incremento: 'patch' }),
  );
  assert.equal(resultado.versao, '0.1.1');
  assert.match(resultado.changelog, /Histórico legado/);
  assert.throws(() => prepararRelease(dados({ mensagens: ['Histórico legado'] })), /revisão/i);
});

test('Release_QuandoCandidatoExistenteOuDuplicado_DeveRejeitar', () => {
  assert.throws(() => prepararRelease(dados({ versaoBase: '0.0.9' })), /candidata/i);
  assert.throws(
    () => prepararRelease(dados({ changelog: '# Changelog\n\n## v0.2.0 — 2026-12-01\n' })),
    /já existe/i,
  );
});

test('Release_QuandoSemMudancasPublicaveis_DeveExigirEscolha', () => {
  assert.throws(() => prepararRelease(dados({ mensagens: [] })), /não há alterações/i);
  assert.throws(
    () => prepararRelease(dados({ mensagens: ['📝 docs(ci): atualizar guia'] })),
    /nenhum incremento/i,
  );
});
