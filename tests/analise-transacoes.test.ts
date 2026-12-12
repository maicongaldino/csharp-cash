import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Transacao } from '../src/app/shared/models/transacao.model';
import {
  agruparTransacoes,
  compararDespesasMensais,
  chaveTemporal,
  interpretarModoVisualizacao,
  filtrarTransacoes,
  interpretarFiltroTransacoes,
  obterTransacoesRecentes,
  resolverCartaoSelecionado,
  paginarRegistros,
} from '../src/app/shared/utils/analise-transacoes.util';

const criar = (
  id: string,
  data: string,
  valor: number,
  tipo: Transacao['tipo'] = 'despesa',
): Transacao => ({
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
  const dados = Array.from({ length: 6 }, (_, i) => criar(String(i), `2026-12-0${i + 1}`, i + 1));
  assert.deepEqual(
    obterTransacoesRecentes(dados).map((t) => t.id),
    ['5', '4', '3', '2', '1'],
  );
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
  assert.deepEqual(
    filtrarTransacoes(dados, { ...filtro, pagamento: 'PIX', data: '2026-12-01', busca: 'pao' }),
    [dados[0]],
  );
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
  assert.deepEqual(
    agruparTransacoes(dados, { mes: null, tipo: null, data: '2026-12-02' }, 'data'),
    [{ chave: '2026-12-01', total: 0.3, quantidade: 2 }],
  );
});

test('seleção de cartão mantém ID válido e retorna ao primeiro após remoção', () => {
  const a = { id: 'a' };
  const b = { id: 'b' };
  assert.equal(resolverCartaoSelecionado([a, b], 'b'), b);
  assert.equal(resolverCartaoSelecionado([a], 'b'), a);
  assert.equal(resolverCartaoSelecionado([], 'b'), undefined);
  assert.equal(resolverCartaoSelecionado([a, b], null), a);
});

test('agrupa semanas na segunda-feira, inclusive na virada de ano', () => {
  assert.equal(chaveTemporal('2027-01-01', 'semana'), '2026-12-28');
  assert.equal(chaveTemporal('2027-01-03', 'semana'), '2026-12-28');
  assert.equal(chaveTemporal('2027-01-04', 'semana'), '2027-01-04');
  assert.equal(chaveTemporal('2027-01-04', 'mes'), '2027-01');
});

test('seleção temporal intersecta período principal e preserva alternativas', () => {
  const dados = [
    criar('a', '2026-12-31', 10),
    criar('b', '2027-01-01', 20),
    criar('c', '2027-01-04', 30),
  ];
  const filtro = { mes: '2027-01', tipo: null, data: '2026-12-28', agrupamento: 'semana' as const };
  assert.deepEqual(filtrarTransacoes(dados, filtro), [dados[1]]);
  assert.deepEqual(agruparTransacoes(dados, filtro, 'data'), [
    { chave: '2026-12-28', total: 20, quantidade: 1 },
    { chave: '2027-01-04', total: 30, quantidade: 1 },
  ]);
  assert.deepEqual(
    filtrarTransacoes(dados, { mes: null, tipo: null, data: '2027-01', agrupamento: 'mes' }),
    [dados[1], dados[2]],
  );
});

test('preferência de visualização aceita somente valores conhecidos', () => {
  assert.equal(interpretarModoVisualizacao('lista'), 'lista');
  assert.equal(interpretarModoVisualizacao('graficos'), 'graficos');
  assert.equal(interpretarModoVisualizacao('combinado'), 'combinado');
  assert.equal(interpretarModoVisualizacao('invalido'), 'combinado');
  assert.equal(interpretarModoVisualizacao(null), 'combinado');
});

test('combina origem fixa ou avulsa com categoria, pagamento e descrição', () => {
  const fixo = { ...criar('a', '2026-12-01', 50), origemFixoId: 'fixo-1', descricao: 'Internet' };
  const avulso = { ...criar('b', '2026-12-02', 25), descricao: 'Internet' };
  const dados = [fixo, avulso];
  assert.deepEqual(
    filtrarTransacoes(dados, {
      mes: '2026-12',
      tipo: 'despesa',
      origem: 'fixo',
      pagamento: 'PIX',
      busca: 'internet',
    }),
    [fixo],
  );
  assert.deepEqual(filtrarTransacoes(dados, { mes: null, tipo: null, origem: 'avulso' }), [avulso]);
});

test('paginação mantém todos os registros em ordem e limita a apresentação', () => {
  const dados = Array.from({ length: 100001 }, (_, i) => i);
  const primeira = paginarRegistros(dados, 1);
  assert.equal(primeira.total, 100001);
  assert.equal(primeira.paginas, 2001);
  assert.equal(primeira.inicio, 1);
  assert.equal(primeira.fim, 50);
  const reunidos = Array.from(
    { length: primeira.paginas },
    (_, i) => paginarRegistros(dados, i + 1).registros,
  ).flat();
  assert.deepEqual(reunidos, dados);
  assert.deepEqual(paginarRegistros(dados, 2001).registros, [100000]);
});

test('paginação ajusta limites quando os dados encolhem ou ficam vazios', () => {
  const dados = Array.from({ length: 51 }, (_, i) => i);
  assert.equal(paginarRegistros(dados, 0).pagina, 1);
  assert.equal(paginarRegistros(dados, 99).pagina, 2);
  assert.equal(paginarRegistros(dados.slice(0, 50), 2).pagina, 1);
  assert.deepEqual(paginarRegistros([], 3), {
    total: 0,
    paginas: 1,
    pagina: 1,
    inicio: 0,
    fim: 0,
    registros: [],
  });
});
