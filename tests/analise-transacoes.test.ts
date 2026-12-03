import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Transacao } from '../src/app/shared/models/transacao.model';
import {
  agruparTransacoes,
  compararDespesasMensais,
  filtrarTransacoes,
  interpretarFiltroTransacoes,
  obterTransacoesRecentes,
  resolverCartaoSelecionado,
} from '../src/app/shared/utils/analise-transacoes.util';

const criar = (id: string, data: string, valor: number, tipo: Transacao['tipo'] = 'despesa'): Transacao => ({
  id,
  data,
  valor,
  tipo,
  descricao: id,
  categoria: 'Outros',
  metodoPagamento: 'PIX',
});

test('interpreta período e tipo com fallback seguro', () => {
  assert.deepEqual(interpretarFiltroTransacoes('historico', 'despesa', '2026-12'), {
    mes: null,
    tipo: 'despesa',
  });
  assert.deepEqual(interpretarFiltroTransacoes('2026-13', 'invalido', '2026-12'), {
    mes: '2026-12',
    tipo: null,
  });
});

test('combina mês e tipo sem modificar registros', () => {
  const dados = [
    criar('a', '2026-12-01', 10),
    criar('b', '2026-11-01', 20),
    criar('c', '2026-12-02', 30, 'receita'),
  ];
  assert.deepEqual(filtrarTransacoes(dados, { mes: '2026-12', tipo: 'despesa' }), [dados[0]]);
  assert.equal(dados.length, 3);
});

test('compara despesas na virada do ano e omite base zero', () => {
  const dados = [
    criar('a', '2025-12-01', 0.1),
    criar('b', '2025-12-02', 0.2),
    criar('c', '2026-01-01', 0.6),
    criar('d', '2026-01-02', 100, 'receita'),
  ];
  assert.deepEqual(compararDespesasMensais(dados, '2026-01'), {
    anterior: 0.3,
    percentual: 100,
  });
  assert.equal(compararDespesasMensais(dados, '2025-12'), null);
});

test('ordena recentes por data, limita cinco e preserva a origem', () => {
  const dados = Array.from({ length: 6 }, (_, i) =>
    criar(String(i), `2026-12-0${i + 1}`, i + 1),
  );
  assert.deepEqual(obterTransacoesRecentes(dados).map((t) => t.id), ['5', '4', '3', '2', '1']);
  assert.equal(dados[0].id, '0');
});


test('intersecta categoria, pagamento, data e busca sem acentos', () => {
  const dados = [
    { ...criar('a', '2026-12-01', 420), categoria: 'Alimentação', descricao: 'Pão' },
    { ...criar('b', '2026-12-01', 180), categoria: 'Alimentação', metodoPagamento: 'DINHEIRO' },
    { ...criar('c', '2026-12-02', 1250), categoria: 'Moradia' },
  ];
  const filtro = { mes: '2026-12', tipo: null, categoria: 'Alimentação' };
  assert.equal(filtrarTransacoes(dados, filtro).length, 2);
  assert.deepEqual(filtrarTransacoes(dados, { ...filtro, pagamento: 'PIX', data: '2026-12-01', busca: 'pao' }), [dados[0]]);
  assert.deepEqual(agruparTransacoes(dados, filtro, 'categoria'), [
    { chave: 'Moradia', total: 1250, quantidade: 1 },
    { chave: 'Alimentação', total: 600, quantidade: 2 },
  ]);
  assert.deepEqual(agruparTransacoes(dados, filtro, 'pagamento'), [
    { chave: 'PIX', total: 420, quantidade: 1 },
    { chave: 'DINHEIRO', total: 180, quantidade: 1 },
  ]);
});

test('agrupa valores em centavos e mantém opções da dimensão selecionada', () => {
  const dados = [criar('a', '2026-12-01', 0.1), criar('b', '2026-12-01', 0.2)];
  assert.deepEqual(agruparTransacoes(dados, { mes: null, tipo: null, data: '2026-12-02' }, 'data'), [
    { chave: '2026-12-01', total: 0.3, quantidade: 2 },
  ]);
});


test('seleção de cartão mantém ID válido e retorna ao primeiro após remoção', () => {
  const a = { id: 'a' };
  const b = { id: 'b' };
  assert.equal(resolverCartaoSelecionado([a, b], 'b'), b);
  assert.equal(resolverCartaoSelecionado([a], 'b'), a);
  assert.equal(resolverCartaoSelecionado([], 'b'), undefined);
  assert.equal(resolverCartaoSelecionado([a, b], null), a);
});
