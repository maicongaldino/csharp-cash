import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarHeaders } from '../tools/publicacao/cache-cloudflare.mjs';
import { HEADERS_SEGURANCA } from '../tools/publicacao/headers-seguranca.mjs';

test('Cache_QuandoRecursoSemHash_DeveRevalidar', () => {
  const headers = gerarHeaders([
    'index.html',
    'ngsw.json',
    'ngsw-worker.js',
    'manifest.webmanifest',
    'metadados-build.json',
    'styles.css',
  ]);
  assert.ok(
    headers.startsWith(
      '/*\n  ! Cache-Control\n  Cache-Control: public, max-age=0, must-revalidate\n',
    ),
  );
  for (const [nome, valor] of Object.entries(HEADERS_SEGURANCA)) {
    assert.ok(headers.includes('  ' + nome + ': ' + valor + '\n'));
  }
});

test('Cache_QuandoBundleComHash_DeveSerImutavelSemDiretivasConflitantes', () => {
  const headers = gerarHeaders([
    'main-ABCD2345.js',
    'styles-HGFEDCBA.css',
    'main-ABCD2345.js',
    'assets/icones/icone-192.png',
  ]);
  assert.match(
    headers,
    /\/main-ABCD2345\.js\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable/,
  );
  assert.match(headers, /\/styles-HGFEDCBA\.css/);
  assert.equal(headers.match(/\/main-/g).length, 1);
  assert.doesNotMatch(headers, /\/assets\//);
});

test('Cache_QuandoMuitosBundles_DeveRespeitarLimiteDeRegras', () => {
  const nomes = Array.from({ length: 130 }, (_, i) => 'chunk' + i + '-ABCD2345.js');
  assert.equal(
    gerarHeaders(nomes)
      .split('\n')
      .filter((linha) => linha.startsWith('/')).length,
    100,
  );
});

test('Seguranca_QuandoGerarPolitica_DeveRestringirConexoesEScripts', () => {
  const csp = HEADERS_SEGURANCA['Content-Security-Policy'];
  assert.match(csp, /connect-src 'self' https:\/\/challenges\.cloudflare\.com(;|$)/);
  assert.match(csp, /script-src 'self' https:\/\/challenges\.cloudflare\.com(;|$)/);
  assert.match(csp, /img-src 'self' data: blob: https:\/\/\*\.googleusercontent\.com(;|$)/);
  assert.match(csp, /frame-src https:\/\/challenges\.cloudflare\.com(;|$)/);
  assert.match(csp, /worker-src 'self'(;|$)/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /'wasm-unsafe-eval'|'unsafe-eval'|http:\/\//);
  assert.equal(HEADERS_SEGURANCA['X-Content-Type-Options'], 'nosniff');
});
