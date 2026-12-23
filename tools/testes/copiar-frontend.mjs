import { cpSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import assert from 'node:assert/strict';

assert.ok(existsSync('frontend/package.json'), 'Workspace frontend ausente');
const destino = mkdtempSync(join(tmpdir(), 'cash-frontend-'));
for (let pasta = destino; ; pasta = dirname(pasta)) {
  for (const nome of ['.git', 'node_modules', 'package.json'])
    assert.ok(!existsSync(join(pasta, nome)), 'Ancestral contaminado: ' + pasta);
  if (dirname(pasta) === pasta) break;
}
const ignorados = new Set([
  '.angular',
  'dist',
  'node_modules',
  '.test-build',
  '.wrangler',
  '.cloudflare',
  'coverage',
]);
cpSync('frontend', destino, {
  recursive: true,
  filter: (caminho) => !ignorados.has(basename(caminho)),
});
console.log(destino);
