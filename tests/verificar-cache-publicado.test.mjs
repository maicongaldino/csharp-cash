import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarCache, listarBundles } from '../tools/publicacao/verificar-cache-publicado.mjs';
import { gerarHeaders } from '../tools/publicacao/cache-cloudflare.mjs';

test('CachePublicado_QuandoRevalidacaoCorreta_DeveAceitar', () => {
  assert.doesNotThrow(() => validarCache('public, max-age=0, must-revalidate', false));
  assert.doesNotThrow(() => validarCache('public, max-age=31536000, immutable', true));
});

test('CachePublicado_QuandoDiretivasConflitam_DeveRejeitar', () => {
  for (const valor of [null, 'max-age=31536000, immutable', 'max-age=0, must-revalidate, max-age=31536000', 'max-age=0']) {
    assert.throws(() => validarCache(valor, false), /incompatível/);
  }
  for (const valor of ['max-age=31536000', 'max-age=31536000, immutable, no-cache', 'max-age=0, max-age=31536000, immutable']) {
    assert.throws(() => validarCache(valor, true), /incompatível/);
  }
});

test('CachePublicado_QuandoGerarHeaders_DeveConferirSomenteBundlesComFingerprint', () => {
  const headers = gerarHeaders(['main-ABCD2345.js', 'styles-HGFEDCBA.css', 'ngsw-worker.js', 'sqlite3.wasm']);
  assert.deepEqual(listarBundles(headers), ['main-ABCD2345.js', 'styles-HGFEDCBA.css']);
});
