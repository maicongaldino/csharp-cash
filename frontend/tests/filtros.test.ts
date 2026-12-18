import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { criarRascunhoFiltros } from '../src/app/shared/utils/filtros.util.js';

test('Filtros_QuandoEditarRascunho_DevePreservarFiltroAplicado', () => {
  const rascunho = criarRascunhoFiltros({ busca: '', categoria: '' });
  const aplicado = { busca: 'Mercado', categoria: 'Casa' };
  rascunho.carregar(aplicado);
  rascunho.alterar('busca', 'Farmácia');
  assert.deepEqual(aplicado, { busca: 'Mercado', categoria: 'Casa' });
  assert.deepEqual(rascunho.valor(), { busca: 'Farmácia', categoria: 'Casa' });
  rascunho.carregar(aplicado);
  assert.deepEqual(rascunho.valor(), aplicado);
});

test('Filtros_QuandoLimpar_DeveRestaurarPadraoSemCompartilharEstado', () => {
  const inicial = { busca: '', ordenacao: 'recentes' };
  const primeiro = criarRascunhoFiltros(inicial);
  const segundo = criarRascunhoFiltros(inicial);
  primeiro.alterar('ordenacao', 'antigos');
  assert.equal(segundo.valor().ordenacao, 'recentes');
  primeiro.limpar();
  assert.deepEqual(primeiro.valor(), inicial);
});
