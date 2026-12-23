import test from 'node:test';
import assert from 'node:assert/strict';
import { manifestosApi, manifestosGit } from '../tools/publicacao/manifestos.mjs';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const version = '1.1.2';
const par = {
  'package.json': { version },
  'package-lock.json': { version, packages: { '': { version } } },
};
const novo = Object.fromEntries(Object.entries(par).map(([k, v]) => ['frontend/' + k, v]));
const sha = 'a'.repeat(40);
function ler(arquivos) {
  return manifestosApi(sha, (caminho) => {
    assert.ok(caminho.endsWith('?ref=' + sha));
    const pasta = caminho.split('?')[0].replace(/^contents\/?/, '');
    if (arquivos[pasta])
      return { content: Buffer.from(JSON.stringify(arquivos[pasta])).toString('base64') };
    return Object.keys(arquivos)
      .filter((k) => !pasta || k.startsWith(pasta + '/'))
      .map((k) => ({ path: !pasta && k.includes('/') ? 'frontend' : k }));
  });
}
test('Contents aceita apenas pares completos em uma única localização', () => {
  for (const arquivos of [par, novo]) assert.equal(ler(arquivos).pacote.version, version);
  for (const arquivos of [
    {},
    { ...par, ...novo },
    { 'package.json': {}, ...novo },
    { 'package.json': {}, 'frontend/package-lock.json': {} },
  ])
    assert.throws(() => ler(arquivos), /layout/);
  assert.throws(
    () => ler({ ...novo, 'frontend/package.json': { version: '1.0.0' } }),
    /divergente/,
  );
  assert.throws(
    () =>
      manifestosApi(sha, () => {
        throw new Error('rede');
      }),
    /rede/,
  );
});
test('Git lê revisão antiga, transição e nova revisão pelo SHA', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'cash-par-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q');
  function testar() {
    git('add', '.');
    git(
      '-c',
      'user.name=Teste',
      '-c',
      'user.email=teste@example.invalid',
      'commit',
      '--no-gpg-sign',
      '--allow-empty',
      '-qm',
      '🐛 fix: corrigir teste',
    );
    assert.equal(manifestosGit(git('rev-parse', 'HEAD'), cwd).pacote.version, version);
  }
  for (const [p, v] of Object.entries(par)) writeFileSync(join(cwd, p), JSON.stringify(v));
  testar();
  const base = git('rev-parse', 'HEAD');
  mkdirSync(join(cwd, 'frontend'));
  for (const p of Object.keys(par)) renameSync(join(cwd, p), join(cwd, 'frontend', p));
  testar();
  testar();
  execFileSync(
    process.execPath,
    [
      fileURLToPath(new URL('../tools/publicacao/preparar-release.mjs', import.meta.url)),
      base,
      'patch',
      '--aplicar',
    ],
    { cwd },
  );
  git('add', '.');
  assert.deepEqual(git('diff', '--cached', '--name-only').split('\n'), [
    'CHANGELOG.md',
    'frontend/package-lock.json',
    'frontend/package.json',
  ]);
});
