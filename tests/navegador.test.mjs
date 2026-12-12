import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidatosNavegador, resolverNavegador } from '../tools/testes/navegador.mjs';

test('prioriza CHROME_BIN explícito sem fallback silencioso', () => {
  const caminho = '/opt/chrome/chrome';
  assert.deepEqual(candidatosNavegador('linux', { CHROME_BIN: caminho }), [caminho]);
  assert.equal(
    resolverNavegador('linux', { CHROME_BIN: caminho }, (p) => p === caminho),
    caminho,
  );
  assert.throws(
    () => resolverNavegador('linux', { CHROME_BIN: caminho }, () => false),
    /CHROME_BIN/,
  );
});

test('detecta instalações convencionais no Windows sem shell', () => {
  const ambiente = {
    ProgramFiles: 'C:/Program Files',
    'ProgramFiles(x86)': 'C:/Program Files (x86)',
  };
  const alvo = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  assert.equal(
    resolverNavegador('win32', ambiente, (p) => p === alvo),
    alvo,
  );
});

test('resolve Chrome no PATH Linux e instalações macOS', () => {
  assert.equal(
    resolverNavegador(
      'linux',
      { PATH: '/usr/bin:/opt/bin' },
      (p) => p === '/usr/bin/google-chrome',
    ),
    '/usr/bin/google-chrome',
  );
  const alvo = '/Applications/Chromium.app/Contents/MacOS/Chromium';
  assert.equal(
    resolverNavegador('darwin', {}, (p) => p === alvo),
    alvo,
  );
});
