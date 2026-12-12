import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { exibirMetadadosTecnicos } from '../src/app/core/versao-aplicacao.js';

test('Metadados_QuandoHomologacaoOuLoopback_DeveMostrarDiagnostico', () => {
  for (const host of [
    'localhost',
    '127.0.0.1',
    '[::1]',
    '::1',
    'csharp-cash-homologacao.baseweb.workers.dev',
  ]) {
    assert.equal(exibirMetadadosTecnicos(host), true, host);
  }
});

test('Metadados_QuandoProducaoOuOrigemDesconhecida_DeveMostrarSomenteVersao', () => {
  for (const host of [
    'csharp-cash.baseweb.workers.dev',
    'cash.exemplo.com',
    'localhost.exemplo.com',
    'csharp-cash-homologacao.baseweb.workers.dev.exemplo.com',
    '',
  ]) {
    assert.equal(exibirMetadadosTecnicos(host), false, host);
  }
});
