import '@angular/compiler';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { ServicoDeAvisos } from '../src/app/core/services/servico-de-avisos.service.js';

test('Avisos_QuandoRepetidos_DeveExibirUmaMensagem', () => {
  const avisos = new ServicoDeAvisos();
  avisos.mostrar('info', 'Backup disponível', 0);
  avisos.mostrar('info', 'Backup disponível', 0);
  assert.equal(avisos.mensagens().length, 1);
});

test('Avisos_QuandoFilaCheia_DevePreservarErrosELimitarTransitorios', () => {
  const avisos = new ServicoDeAvisos();
  avisos.mostrar('erro', 'Não foi possível salvar', 0);
  for (let i = 0; i < 5; i++) avisos.mostrar('info', String(i), 0);
  assert.deepEqual(avisos.mensagens().map((a) => a.texto), ['Não foi possível salvar', '2', '3', '4']);
});

test('Avisos_QuandoFechado_DeveRemoverMensagem', () => {
  const avisos = new ServicoDeAvisos();
  avisos.erro('Não foi possível salvar');
  const aviso = avisos.mensagens()[0];
  assert.ok(aviso);
  avisos.remover(aviso.id);
  assert.equal(avisos.mensagens().length, 0);
});
