import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Transacao } from '../src/app/shared/models/transacao.model';
import {
  calcularCompromissosMensais,
  compararJanelasDespesas,
  evolucaoMensal,
  intensidadeDiaria,
  intensidadeHistorica,
  distribuicaoDespesas,
} from '../src/app/shared/utils/inteligencia-financeira.util';

const gasto = (data: string, valor: number, categoria = 'Casa'): Transacao => ({
  id: data + categoria,
  descricao: categoria,
  data,
  valor,
  categoria,
  metodoPagamento: 'PIX',
  tipo: 'despesa',
});

test('Evolucao_QuandoMesSemRegistros_DeveMostrarLacuna', () => {
  const meses = evolucaoMensal([gasto('2026-12-01', 0.1), gasto('2026-12-02', 0.2)], '2026-12');
  assert.equal(meses.length, 6);
  assert.equal(meses[4].despesas, null);
  assert.equal(meses[5].despesas, 0.3);
});

test('Comparacao_QuandoMesEmCurso_DeveCompararDiasEquivalentes', () => {
  const resultado = compararJanelasDespesas(
    [
      gasto('2026-11-01', 100),
      gasto('2026-11-30', 900),
      gasto('2026-12-01', 80),
      gasto('2026-12-30', 900),
      gasto('2026-12-01', 10, 'Nova'),
    ],
    '2026-12',
    new Date(2026, 11, 2),
  );
  assert.equal(resultado?.totalAnterior, 100);
  assert.equal(resultado?.totalAtual, 90);
  assert.equal(resultado?.percentual, -10);
  assert.equal(resultado?.categorias.find((c) => c.categoria === 'Nova')?.percentual, null);
  assert.equal(
    compararJanelasDespesas([gasto('2026-11-01', 100)], '2026-12', new Date(2026, 11, 2)),
    null,
  );
});

test('Intensidade_QuandoFevereiroBissexto_DevePreservarDiasCivis', () => {
  const mapa = intensidadeDiaria([gasto('2024-02-29', 100)], '2024-02');
  assert.equal(mapa.dias.length, 29);
  assert.equal(mapa.deslocamento, 3);
  assert.equal(mapa.dias[0].total, null);
  assert.equal(mapa.dias[28].intensidade, 4);
});

test('Compromissos_QuandoPagamentoRegistrado_DeveEvitarDuplicidade', () => {
  const fixos = [
    {
      id: 'f',
      descricao: 'Internet',
      valor: 100,
      diaVencimento: 5,
      categoria: 'Casa',
      metodoPagamento: 'PIX',
    },
  ];
  const registrado = { ...gasto('2026-12-01', 100), origemFixoId: 'f' };
  const resultado = calcularCompromissosMensais(
    [registrado, gasto('2026-12-20', 50)],
    fixos,
    1000,
    new Date(2026, 11, 2),
  );
  assert.equal(resultado.despesas, 100);
  assert.equal(resultado.futuras, 50);
  assert.equal(resultado.pendentes, 0);
  assert.equal(resultado.percentual, 15);
  assert.equal(resultado.restantePrevisto, 850);
  assert.equal(resultado.saldoProjetado, -150);
  assert.equal(calcularCompromissosMensais([], fixos, 0, new Date(2026, 11, 2)).percentual, null);
});

test('Distribuicao_QuandoLimitaCategorias_DevePreservarTotal', () => {
  const dados = distribuicaoDespesas(
    [gasto('2026-12-01', 60, 'A'), gasto('2026-12-02', 30, 'B'), gasto('2026-12-03', 10, 'C')],
    1,
  );
  assert.deepEqual(dados, [
    { categoria: 'A', valor: 60, percentual: 60 },
    { categoria: null, valor: 40, percentual: 40 },
  ]);
  assert.deepEqual(distribuicaoDespesas([], 8), []);
});

test('Compromissos_QuandoPagamentoPrevistoEmOutroMes_DeveManterObrigacaoAtual', () => {
  const fixos = [
    {
      id: 'f',
      descricao: 'Internet',
      valor: 100,
      diaVencimento: 5,
      categoria: 'Casa',
      metodoPagamento: 'PIX',
    },
  ];
  const pagamento = { ...gasto('2027-01-02', 100), origemFixoId: 'f', competenciaFixo: '2026-12' };
  const resultado = calcularCompromissosMensais([pagamento], fixos, 1000, new Date(2026, 11, 2));
  assert.equal(resultado.pendentes, 100);
  assert.equal(resultado.futuras, 0);
  assert.equal(resultado.comprometido, 100);
});

test('IntensidadeHistorica_QuandoCruzaAno_DeveUsarEscalaComumEPreservarLacunas', () => {
  const mapas = intensidadeHistorica(
    [
      gasto('2025-12-31', 100),
      gasto('2026-01-01', 25),
      gasto('2026-01-02', 0),
      gasto('2025-09-01', 1000),
    ],
    '2026-01',
  );
  assert.deepEqual(
    mapas.map((mapa) => mapa.competencia),
    ['2025-10', '2025-11', '2025-12', '2026-01'],
  );
  assert.equal(mapas[2].dias[30].intensidade, 4);
  assert.equal(mapas[3].dias[0].intensidade, 1);
  assert.equal(mapas[3].dias[1].total, 0);
  assert.equal(mapas[3].dias[2].total, null);
  assert.deepEqual(intensidadeHistorica([], 'invalido'), []);
});
