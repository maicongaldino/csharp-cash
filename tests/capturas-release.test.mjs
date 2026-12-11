import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { capturasRelease, validarCapturaRelease } from '../tools/publicacao/capturas-release.mjs';

test('A galeria usa três nomes fixos que o README incorpora', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
  assert.deepEqual(
    [...capturasRelease.keys()],
    ['dashboard-1440-escuro.png', 'dashboard-390-claro.png', 'transacoes-1440-escuro.png'],
  );
  for (const nome of capturasRelease.keys()) {
    assert.ok(readme.includes('/releases/latest/download/' + nome + ')'), nome);
  }
});

test('O workflow captura após autorização e antes do deploy, e publica após conferir os anexos', async () => {
  const workflow = await readFile(
    new URL('../.github/workflows/validar-release.yml', import.meta.url),
    'utf8',
  );
  const registro = await readFile(
    new URL('../tools/publicacao/registro-release.mjs', import.meta.url),
    'utf8',
  );
  const captura = workflow.indexOf('npm run demo:capturas');
  assert.ok(captura > workflow.indexOf('registro-release.mjs conferir'));
  assert.ok(captura < workflow.indexOf('wrangler deploy '));
  assert.match(
    workflow,
    /Capturar galeria fictícia no candidato homologado\s+if: inputs\.publicar_producao && steps\.registro\.outputs\.estado != 'publicada'/,
  );
  assert.ok(registro.indexOf('Captura anexada diverge') < registro.indexOf("'--draft=false'"));
});

test('Validação recusa captura truncada, rotulada incorretamente ou grande demais', () => {
  const nome = 'dashboard-390-claro.png';
  assert.throws(() => validarCapturaRelease(nome, Buffer.alloc(32)), /PNG/);
  assert.throws(() => validarCapturaRelease(nome, Buffer.alloc(1024 * 1024 + 1)), /PNG/);
  assert.throws(() => validarCapturaRelease('outro.png', Buffer.alloc(32)), /inesperada/);

  const dados = Buffer.from(
    '89504e470d0a1a0a0000000d494844520000018600000384080200000000000000' +
      '000000014944415400000000000000000049454e44ae426082',
    'hex',
  );
  assert.doesNotThrow(() => validarCapturaRelease(nome, dados));
  assert.throws(() => validarCapturaRelease(nome, dados.subarray(0, -1)), /PNG/);
  assert.throws(() => validarCapturaRelease('dashboard-1440-escuro.png', dados), /dimensões/);
});
