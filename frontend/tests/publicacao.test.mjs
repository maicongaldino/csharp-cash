import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import {
  validarBaseHref,
  validarPwaCandidato,
} from '../tools/publicacao/validar-pwa-candidato.mjs';

async function fixture(t) {
  const pasta = await mkdtemp(resolve(tmpdir(), 'cash-pwa-'));
  t.after(() => rm(pasta, { recursive: true, force: true }));
  const recursos = {
    'index.html': '<html><head><base href="/"></head></html>',
    'ngsw-worker.js': '// worker fictício',
    'metadados-build.json': '{}',
    'manifest.webmanifest': JSON.stringify({ scope: './', start_url: './' }),
  };
  const hashTable = {};
  for (const [nome, bytes] of Object.entries(recursos)) {
    await writeFile(resolve(pasta, nome), bytes);
    if (nome !== 'ngsw-worker.js')
      hashTable['/' + nome] = createHash('sha1').update(bytes).digest('hex');
  }
  await writeFile(
    resolve(pasta, 'ngsw.json'),
    JSON.stringify({
      index: '/index.html',
      hashTable,
      assetGroups: [{ installMode: 'prefetch', urls: Object.keys(hashTable) }],
    }),
  );
  return pasta;
}

test('PWA_QuandoCandidatoValido_DeveConferirHashesSemAlterarArquivos', async (t) => {
  const pasta = await fixture(t);
  const anterior = await readFile(resolve(pasta, 'ngsw.json'));
  assert.equal(await validarPwaCandidato(pasta), 3);
  assert.deepEqual(await readFile(resolve(pasta, 'ngsw.json')), anterior);
});

test('PWA_QuandoBaseIncorreta_DeveRejeitar', async (t) => {
  const pasta = await fixture(t);
  await writeFile(resolve(pasta, 'index.html'), '<base href="/antigo/">');
  await assert.rejects(validarPwaCandidato(pasta), /Base href/);
});

test('PWA_QuandoRecursoModificado_DeveRejeitar', async (t) => {
  const pasta = await fixture(t);
  await writeFile(resolve(pasta, 'metadados-build.json'), '{"alterado":true}');
  await assert.rejects(validarPwaCandidato(pasta), /Integridade inválida/);
});

test('PWA_QuandoWasmLegadoNoManifesto_DeveRejeitar', async (t) => {
  const pasta = await fixture(t);
  await writeFile(resolve(pasta, 'sqlite3.wasm'), 'wasm');
  const manifesto = JSON.parse(await readFile(resolve(pasta, 'ngsw.json'), 'utf8'));
  manifesto.hashTable['/sqlite3.wasm'] = createHash('sha1').update('wasm').digest('hex');
  await writeFile(resolve(pasta, 'ngsw.json'), JSON.stringify(manifesto));
  await assert.rejects(validarPwaCandidato(pasta), /SQLite\/WASM legado/);
});

test('PWA_QuandoEscopoIncorretoOuExterno_DeveRejeitar', async (t) => {
  const pasta = await fixture(t);
  for (const scope of ['/antigo/', 'https://externo.invalid/', '/?x=1', undefined]) {
    await writeFile(
      resolve(pasta, 'manifest.webmanifest'),
      JSON.stringify({ scope, start_url: './' }),
    );
    await assert.rejects(validarPwaCandidato(pasta), /Escopo ou início/);
  }
});

test('PWA_QuandoLinkSimbolico_DeveRejeitar', async (t) => {
  const pasta = await fixture(t);
  await rm(resolve(pasta, 'ngsw-worker.js'));
  await symlink(resolve(pasta, 'index.html'), resolve(pasta, 'ngsw-worker.js'));
  await assert.rejects(validarPwaCandidato(pasta), /Link simbólico/);
});

test('PWA_QuandoPrefetchIncompleto_DeveRejeitar', async (t) => {
  const pasta = await fixture(t);
  const manifesto = JSON.parse(await readFile(resolve(pasta, 'ngsw.json'), 'utf8'));
  manifesto.assetGroups[0].urls = manifesto.assetGroups[0].urls.filter(
    (url) => !url.endsWith('.webmanifest'),
  );
  await writeFile(resolve(pasta, 'ngsw.json'), JSON.stringify(manifesto));
  await assert.rejects(validarPwaCandidato(pasta), /prefetch/);
});

test('PWA_QuandoHashApontaParaForaDaRaiz_DeveRejeitar', async (t) => {
  const pasta = await fixture(t);
  const manifesto = JSON.parse(await readFile(resolve(pasta, 'ngsw.json'), 'utf8'));
  manifesto.hashTable['/%2e%2e/fora'] = 'a'.repeat(40);
  await writeFile(resolve(pasta, 'ngsw.json'), JSON.stringify(manifesto));
  await assert.rejects(validarPwaCandidato(pasta), /Caminho inválido/);
});

test('PWA_QuandoBaseRaizComSintaxeHtmlEquivalente_DeveAceitar', async (t) => {
  const pasta = await fixture(t);
  const manifesto = JSON.parse(await readFile(resolve(pasta, 'ngsw.json'), 'utf8'));
  for (const base of [
    '<base href="/">',
    '<base href="/" />',
    '<base href="/"/>',
    "<BASE HREF = '/' >",
  ]) {
    const html = '<html><head>' + base + '</head></html>';
    await writeFile(resolve(pasta, 'index.html'), html);
    manifesto.hashTable['/index.html'] = createHash('sha1').update(html).digest('hex');
    await writeFile(resolve(pasta, 'ngsw.json'), JSON.stringify(manifesto));
    assert.equal(await validarPwaCandidato(pasta), 3);
  }
});

test('PWA_QuandoBaseAusenteDuplicadaOuNaoRaiz_DeveRejeitar', () => {
  for (const html of [
    '',
    '<base href="/antigo/" />',
    '<base href="//externo.invalid/" />',
    '<base href="https://externo.invalid/" />',
    '<base href="./" />',
    '<base href="/?x=1" />',
    '<base href="/#x" />',
    '<base href="/" /><base href="/outro/">',
    '<!-- <base href="/" /> -->',
    '<base href="/outro/" href="/" />',
  ]) {
    assert.throws(() => validarBaseHref(html), /Base href incompatível/);
  }
});

test('PWA_QuandoComentarioInterrompeTagOuAtributo_DeveRejeitar', () => {
  for (const html of [
    '<ba<!-- comentário -->se href="/">',
    '<base hr<!-- comentário -->ef="/">',
    '<!-- aberto <base href="/">',
    '<!-- <!-- ambíguo --> <base href="/">',
    '<!-- ambíguo --!> <base href="/">',
    '<!--><base href="/outro/"> --><base href="/">',
    '<!---><base href="/outro/"> --><base href="/">',
  ]) {
    assert.throws(() => validarBaseHref(html), /Base href incompatível/);
  }
});

test('PWA_QuandoComentarioValido_DeveIgnorarBaseComentadaSemUnirTexto', () => {
  assert.doesNotThrow(() => validarBaseHref('<!-- <base href="/antigo/"> --><base href="/">'));
});
