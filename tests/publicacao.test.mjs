import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { prepararPages } from '../tools/publicacao/preparar-pages.mjs';

async function fixture(t) {
  const pasta = await mkdtemp(resolve(tmpdir(), 'cash-pages-'));
  t.after(() => rm(pasta, { recursive: true, force: true }));
  await mkdir(resolve(pasta, 'assets/sqlite/vendor'), { recursive: true });
  const recursos = {
    'index.html': '<html><head><base href="/csharp-cash/"></head></html>',
    'assets/sqlite/vendor/sqlite3.wasm': 'wasm fictício',
    'assets/sqlite/vendor/index.mjs': 'export {};',
    'ngsw-worker.js': '// worker fictício',
    'manifest.webmanifest': JSON.stringify({ scope: './', start_url: './' }),
  };
  const hashTable = {};
  for (const [nome, bytes] of Object.entries(recursos)) {
    await writeFile(resolve(pasta, nome), bytes);
    hashTable['/csharp-cash/' + nome] = createHash('sha1').update(bytes).digest('hex');
  }
  await writeFile(resolve(pasta, 'ngsw.json'), JSON.stringify({ index: '/csharp-cash/index.html', hashTable }));
  return pasta;
}

test('prepara fallback SPA e checksums sem alterar index', async (t) => {
  const pasta = await fixture(t);
  assert.equal(await prepararPages(pasta), 8);
  assert.deepEqual(await readFile(resolve(pasta, '404.html')), await readFile(resolve(pasta, 'index.html')));
  assert.equal(await readFile(resolve(pasta, '.nojekyll'), 'utf8'), '');
  const manifesto = await readFile(resolve(pasta, 'SHA256SUMS.txt'), 'utf8');
  assert.match(manifesto, /[a-f0-9]{64}  404\.html/);
  await prepararPages(pasta);
  assert.equal(await readFile(resolve(pasta, 'SHA256SUMS.txt'), 'utf8'), manifesto);
});

test('rejeita base incorreta', async (t) => {
  const pasta = await fixture(t);
  await writeFile(resolve(pasta, 'index.html'), '<base href="/">');
  await assert.rejects(prepararPages(pasta), /Base href/);
});

test('rejeita recurso modificado depois do build', async (t) => {
  const pasta = await fixture(t);
  await writeFile(resolve(pasta, 'assets/sqlite/vendor/sqlite3.wasm'), 'alterado');
  await assert.rejects(prepararPages(pasta), /Integridade inválida/);
});

test('rejeita banco de dados no artefato', async (t) => {
  const pasta = await fixture(t);
  await writeFile(resolve(pasta, 'backup.db'), 'fictício');
  await assert.rejects(prepararPages(pasta), /Arquivo não permitido/);
});

test('rejeita escopo incorreto da PWA', async (t) => {
  const pasta = await fixture(t);
  await writeFile(resolve(pasta, 'manifest.webmanifest'), JSON.stringify({ scope: '/', start_url: './' }));
  await assert.rejects(prepararPages(pasta), /Escopo ou início/);
});

test('rejeita escopo externo mesmo com o caminho correto', async (t) => {
  const pasta = await fixture(t);
  await writeFile(resolve(pasta, 'manifest.webmanifest'), JSON.stringify({ scope: 'https://externo.invalid/csharp-cash/', start_url: './' }));
  await assert.rejects(prepararPages(pasta), /Escopo ou início/);
});

test('rejeita link simbólico antes de gerar fallback', async (t) => {
  const pasta = await fixture(t);
  await symlink(resolve(pasta, 'index.html'), resolve(pasta, '404.html'));
  await assert.rejects(prepararPages(pasta), /Link simbólico/);
});

test('rejeita arquivos auxiliares de banco SQLite', async (t) => {
  const pasta = await fixture(t);
  await writeFile(resolve(pasta, 'backup.db-wal'), 'fictício');
  await assert.rejects(prepararPages(pasta), /Arquivo não permitido/);
});

test('inclui manifesto aninhado na verificação de integridade', async (t) => {
  const pasta = await fixture(t);
  await writeFile(resolve(pasta, 'assets/SHA256SUMS.txt'), 'fictício');
  await prepararPages(pasta);
  assert.match(await readFile(resolve(pasta, 'SHA256SUMS.txt'), 'utf8'), /  assets\/SHA256SUMS\.txt/);
});
