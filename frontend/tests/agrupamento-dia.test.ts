import test from 'node:test';
import assert from 'node:assert/strict';
import {
  agruparTransacoesPorDia,
  formatarCabecalhoDia,
  obterDataRelativaISO,
} from '../src/app/shared/utils/agrupamento-dia.util';
import type { Transacao } from '../src/app/shared/models/transacao.model';

test('obterDataRelativaISO calcula hoje e ontem sem depender de UTC', () => {
  const referencia = new Date(2026, 11, 23, 2, 15, 0);
  assert.equal(obterDataRelativaISO(0, referencia), '2026-12-23');
  assert.equal(obterDataRelativaISO(-1, referencia), '2026-12-22');
  assert.equal(obterDataRelativaISO(1, referencia), '2026-12-24');
});

test('formatarCabecalhoDia distingue Hoje, Ontem e datas anteriores', () => {
  const referencia = new Date(2026, 11, 23, 12, 0, 0);
  const hoje = formatarCabecalhoDia('2026-12-23', referencia);
  const ontem = formatarCabecalhoDia('2026-12-22', referencia);
  const anoAnterior = formatarCabecalhoDia('2025-05-10', referencia);

  assert.equal(hoje.rotulo, 'Hoje');
  assert.ok(hoje.subtitulo);
  assert.equal(ontem.rotulo, 'Ontem');
  assert.ok(ontem.subtitulo);
  assert.ok(anoAnterior.subtitulo?.includes('2025'));
});

test('agruparTransacoesPorDia preserva ordem e calcula subtotais com precisão', () => {
  const referencia = new Date(2026, 11, 23, 12, 0, 0);
  const lista: Transacao[] = [
    {
      id: '1',
      descricao: 'Mercado',
      valor: 45.1,
      data: '2026-12-23',
      categoria: 'Alimentacao',
      metodoPagamento: 'PIX',
      tipo: 'despesa',
    },
    {
      id: '2',
      descricao: 'Padaria',
      valor: 12.2,
      data: '2026-12-23',
      categoria: 'Alimentacao',
      metodoPagamento: 'DINHEIRO',
      tipo: 'despesa',
    },
    {
      id: '3',
      descricao: 'Reembolso',
      valor: 30,
      data: '2026-12-22',
      categoria: 'Outros',
      metodoPagamento: 'PIX',
      tipo: 'receita',
    },
  ];

  const grupos = agruparTransacoesPorDia(lista, referencia);
  assert.equal(grupos.length, 2);
  assert.equal(grupos[0].rotulo, 'Hoje');
  assert.equal(grupos[0].registros.length, 2);
  assert.equal(grupos[0].totalDespesas, 57.3);
  assert.equal(grupos[0].totalLiquido, -57.3);

  assert.equal(grupos[1].rotulo, 'Ontem');
  assert.equal(grupos[1].totalReceitas, 30);
  assert.equal(grupos[1].totalLiquido, 30);
});
