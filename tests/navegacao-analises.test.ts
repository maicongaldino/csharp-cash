import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  direcaoDeslize,
  paginaAdjacente,
} from '../src/app/design-system/components/central-analises/navegacao-analises.util.js';

const paginas = [
  { id: 'evolucao', rotulo: 'Evolução' },
  { id: 'saldo', rotulo: 'Saldo' },
];

test('NavegacaoAnalises_QuandoNoLimite_DevePermanecerNoGrupo', () => {
  assert.equal(paginaAdjacente(paginas, 'evolucao', -1), 'evolucao');
  assert.equal(paginaAdjacente(paginas, 'evolucao', 1), 'saldo');
  assert.equal(paginaAdjacente(paginas, 'saldo', 1), 'saldo');
  assert.equal(paginaAdjacente(paginas, 'saldo', -1), 'evolucao');
});

test('NavegacaoAnalises_QuandoDeslizar_DevePreservarRolagemVertical', () => {
  assert.equal(direcaoDeslize(-80, 14), 1);
  assert.equal(direcaoDeslize(80, 14), -1);
  assert.equal(direcaoDeslize(35, 0), 0);
  assert.equal(direcaoDeslize(80, 90), 0);
});
