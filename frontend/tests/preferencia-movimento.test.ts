import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  movimentoReduzido,
  normalizarPreferenciaMovimento,
  type PreferenciaMovimento,
} from '../src/app/core/services/preferencia-movimento';

test('Movimento_QuandoSeguirSistema_DeveRespeitarPreferenciaDoDispositivo', () => {
  assert.equal(movimentoReduzido('sistema', true), true);
  assert.equal(movimentoReduzido('sistema', false), false);
});

test('Movimento_QuandoEscolhaExplicita_DevePrevalecerSobreSistema', () => {
  for (const sistema of [true, false]) {
    assert.equal(movimentoReduzido('completas', sistema), false);
    assert.equal(movimentoReduzido('reduzidas', sistema), true);
  }
});

test('Movimento_QuandoPreferenciaAusenteOuInvalida_DeveSeguirSistema', () => {
  for (const valor of [undefined, null, '', 'invalido', {}, true]) {
    assert.equal(normalizarPreferenciaMovimento(valor), 'sistema');
  }
  const preferencias: PreferenciaMovimento[] = ['sistema', 'completas', 'reduzidas'];
  for (const preferencia of preferencias) {
    assert.equal(normalizarPreferenciaMovimento(preferencia), preferencia);
  }
});
