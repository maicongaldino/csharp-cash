import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validarVersao } from '../tools/publicacao/validar-versao.mjs';

test('Versao_QuandoPublicar_DeveSerSuperiorAVersaoAnterior', () => {
  for (const atual of ['0.0.2', '0.1.0', '1.0.0']) {
    assert.doesNotThrow(() => validarVersao(atual, '0.0.1', atual, atual));
  }
  for (const atual of ['0.0.1', '0.0.0']) {
    assert.throws(() => validarVersao(atual, '0.0.1', atual, atual), /superior/);
  }
});

test('Versao_QuandoFormatoOuLockInvalido_DeveRejeitar', () => {
  assert.throws(() => validarVersao('1.0.0-beta', undefined, '1.0.0-beta', '1.0.0-beta'), /MAJOR/);
  assert.throws(() => validarVersao('1.0.0', undefined, '0.9.0', '1.0.0'), /divergente/);
  assert.throws(() => validarVersao('1.0.0', undefined, '1.0.0', '0.9.0'), /divergente/);
});

test('Versao_QuandoManifestosAtuais_DeveManterFonteUnica', () => {
  const pacote = JSON.parse(
    readFileSync(new URL('../frontend/package.json', import.meta.url), 'utf8'),
  );
  const lock = JSON.parse(
    readFileSync(new URL('../frontend/package-lock.json', import.meta.url), 'utf8'),
  );
  assert.doesNotThrow(() =>
    validarVersao(pacote.version, undefined, lock.version, lock.packages[''].version),
  );
});
