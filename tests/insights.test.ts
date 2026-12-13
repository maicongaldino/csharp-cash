import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { calcularInsights } from '../src/app/core/services/insights-financeiros.js';
import { reconciliarNotificacoes } from '../src/app/core/services/estado-notificacoes.js';
import { buscarDestinos } from '../src/app/core/layout/busca-navegacao.js';
import type { AppData } from '../src/app/shared/models/app-data.model.js';

const dados = (): AppData => ({
  transacoes: [],
  fixos: [],
  cartoes: [],
  config: {
    rendaMensal: 0,
    metaEconomiaPorcentagem: 0,
    dinheiroGuardadoAtual: 0,
    objetivoFinanceiro: 0,
    nomeObjetivoFinanceiro: '',
  },
});

test('Busca_QuandoSemAcento_DeveEncontrarCartoes', () => {
  assert.equal(buscarDestinos('cartao')[0]?.rota, 'carteira');
});

test('Busca_QuandoTermoDesconhecido_DeveRetornarVazio', () => {
  assert.equal(buscarDestinos('xyz123').length, 0);
});

test('Insights_QuandoSemDados_DeveOmitirConclusoes', () => {
  assert.deepEqual(calcularInsights(dados(), new Date(2026, 11, 2)), []);
});

test('Insights_QuandoObjetivoAtingido_DeveApresentarConquista', () => {
  const entrada = dados();
  entrada.config.objetivoFinanceiro = 100;
  entrada.config.dinheiroGuardadoAtual = 100;
  assert.equal(calcularInsights(entrada, new Date(2026, 11, 2))[0]?.tipo, 'sucesso');
});

test('Insights_QuandoPagamentoRegistrado_DeveOmitirConta', () => {
  const entrada = dados();
  entrada.fixos.push({
    id: 'f',
    descricao: 'Internet',
    valor: 100,
    diaVencimento: 2,
    categoria: 'Casa',
    metodoPagamento: 'PIX',
  });
  const hoje = new Date(2026, 11, 2);
  assert.equal(calcularInsights(entrada, hoje)[0]?.rota, 'fixos');
  entrada.transacoes.push({
    id: 't',
    descricao: 'Internet',
    valor: 100,
    data: '2026-12-02',
    tipo: 'despesa',
    categoria: 'Casa',
    metodoPagamento: 'PIX',
    origemFixoId: 'f',
  });
  assert.deepEqual(calcularInsights(entrada, hoje), []);
});

test('Insights_QuandoViradaDeAno_DeveConsiderarProximoMes', () => {
  const entrada = dados();
  entrada.fixos.push({
    id: 'f',
    descricao: 'Internet',
    valor: 100,
    diaVencimento: 2,
    categoria: 'Casa',
    metodoPagamento: 'PIX',
  });
  entrada.transacoes.push({
    id: 't',
    descricao: 'Internet',
    valor: 100,
    data: '2026-12-02',
    tipo: 'despesa',
    categoria: 'Casa',
    metodoPagamento: 'PIX',
    origemFixoId: 'f',
  });
  assert.equal(calcularInsights(entrada, new Date(2026, 11, 30))[0]?.rota, 'fixos');
});

test('Notificacoes_QuandoLida_DeveManterSituacaoAtiva', () => {
  const atual = [{ chave: 'a', categoria: 'fixos' }];
  const inicial = reconciliarNotificacoes([], atual, 1000);
  const lida = inicial.map((i) => ({ ...i, lida: true }));
  assert.equal(reconciliarNotificacoes(lida, atual, 2000)[0]?.lida, true);
  assert.equal(reconciliarNotificacoes(lida, atual, 2000)[0]?.ativa, true);
});

test('Notificacoes_QuandoCondicaoDesaparece_DeveEncerrarEExpirar', () => {
  const inicial = reconciliarNotificacoes([], [{ chave: 'a', categoria: 'fixos' }], 1000);
  assert.equal(reconciliarNotificacoes(inicial, [], 2000)[0]?.ativa, false);
  const encerradas = reconciliarNotificacoes(inicial, [], 2000);
  assert.deepEqual(reconciliarNotificacoes(encerradas, [], 32 * 86400000), []);
});

test('Notificacoes_QuandoCondicaoRetorna_DeveVoltarComoNaoLida', () => {
  const atual = [{ chave: 'a', categoria: 'fixos' }];
  const inicial = reconciliarNotificacoes([], atual, 1000).map((i) => ({ ...i, lida: true }));
  const encerradas = reconciliarNotificacoes(inicial, [], 2000);
  assert.equal(reconciliarNotificacoes(encerradas, atual, 3000)[0]?.lida, false);
});

test('Insights_QuandoPagamentoAntecipado_DeveQuitarSomenteCompetenciaCorrespondente', () => {
  const entrada = dados();
  entrada.fixos.push({
    id: 'f',
    descricao: 'Internet',
    valor: 100,
    diaVencimento: 2,
    categoria: 'Casa',
    metodoPagamento: 'PIX',
    vigenteDesde: '2026-12',
  });
  entrada.transacoes.push({
    id: 't',
    descricao: 'Internet',
    valor: 100,
    data: '2026-11-30',
    tipo: 'despesa',
    categoria: 'Casa',
    metodoPagamento: 'PIX',
    origemFixoId: 'f',
    competenciaFixo: '2026-12',
  });
  assert.deepEqual(calcularInsights(entrada, new Date(2026, 11, 2)), []);
  assert.deepEqual(calcularInsights({ ...entrada, transacoes: [] }, new Date(2026, 10, 2)), []);
  assert.equal(calcularInsights(entrada, new Date(2027, 0, 2))[0]?.rota, 'fixos');
});

test('Insights_QuandoReajusteFuturo_DeveUsarVencimentoAnterior', () => {
  const entrada = dados();
  entrada.fixos.push({
    id: 'f',
    descricao: 'Internet',
    valor: 130,
    diaVencimento: 20,
    categoria: 'Casa',
    metodoPagamento: 'PIX',
    vigenteDesde: '2027-01',
    historico: [
      {
        descricao: 'Internet',
        valor: 100,
        diaVencimento: 3,
        categoria: 'Casa',
        metodoPagamento: 'PIX',
        vigenteAte: '2026-12',
      },
    ],
  });
  assert.equal(calcularInsights(entrada, new Date(2026, 11, 2))[0]?.rota, 'fixos');
  assert.deepEqual(calcularInsights(entrada, new Date(2027, 0, 2)), []);
});

test('Insights_QuandoDespesasDiminuemEmPeriodoEquivalente_DeveExplicarReducao', () => {
  const entrada = dados();
  entrada.transacoes.push(
    {
      id: 'a',
      descricao: 'Mercado',
      valor: 1000,
      data: '2026-11-01',
      tipo: 'despesa',
      categoria: 'Alimentação',
      metodoPagamento: 'PIX',
    },
    {
      id: 'b',
      descricao: 'Mercado',
      valor: 800,
      data: '2026-12-01',
      tipo: 'despesa',
      categoria: 'Alimentação',
      metodoPagamento: 'PIX',
    },
    {
      id: 'c',
      descricao: 'Mercado',
      valor: 1000,
      data: '2026-12-30',
      tipo: 'despesa',
      categoria: 'Alimentação',
      metodoPagamento: 'PIX',
    },
  );
  const insight = calcularInsights(entrada, new Date(2026, 11, 2))[0];
  assert.equal(insight?.tipo, 'sucesso');
  assert.match(insight?.descricao ?? '', /20% a menos/);
});

test('Insights_QuandoVariacaoImaterial_DeveOmitirAviso', () => {
  const entrada = dados();
  entrada.transacoes.push(
    {
      id: 'a',
      descricao: 'Mercado',
      valor: 1,
      data: '2026-11-01',
      tipo: 'despesa',
      categoria: 'Alimentação',
      metodoPagamento: 'PIX',
    },
    {
      id: 'b',
      descricao: 'Mercado',
      valor: 2,
      data: '2026-12-01',
      tipo: 'despesa',
      categoria: 'Alimentação',
      metodoPagamento: 'PIX',
    },
  );
  assert.deepEqual(calcularInsights(entrada, new Date(2026, 11, 2)), []);
});

test('Insights_QuandoDirecaoMuda_DeveDistinguirAvisos', () => {
  const entrada = dados();
  entrada.transacoes.push(
    {
      id: 'a',
      descricao: 'Mercado',
      valor: 1000,
      data: '2026-11-01',
      tipo: 'despesa',
      categoria: 'Alimentação',
      metodoPagamento: 'PIX',
    },
    {
      id: 'b',
      descricao: 'Mercado',
      valor: 800,
      data: '2026-12-01',
      tipo: 'despesa',
      categoria: 'Alimentação',
      metodoPagamento: 'PIX',
    },
  );
  const hoje = new Date(2026, 11, 2);
  const reducao = calcularInsights(entrada, hoje)[0];
  entrada.transacoes[1].valor = 1200;
  const aumento = calcularInsights(entrada, hoje)[0];
  assert.notEqual(reducao?.id, aumento?.id);
  assert.deepEqual(aumento?.parametros, { periodo: '2026-12', tipo: 'despesa' });
});

test('Insights_QuandoObjetivoProximo_DeveExplicarPrevisaoSemInventarAporteReal', () => {
  const entrada = dados();
  entrada.config = {
    nomeObjetivoFinanceiro: 'R3',
    objetivoFinanceiro: 10000,
    dinheiroGuardadoAtual: 7500,
    rendaMensal: 5000,
    metaEconomiaPorcentagem: 10,
  };
  const insight = calcularInsights(entrada, new Date(2026, 11, 2))[0];
  assert.match(insight?.titulo ?? '', /R3/);
  assert.match(insight?.descricao ?? '', /aporte planejado.*5 meses/);
});

test('Notificacoes_QuandoRecebemCamposExtras_DevePersistirApenasMetadados', () => {
  const atual = [{ chave: 'a', categoria: 'planejamento', id: 'meta:valor-ficticio' }];
  const [ativa] = reconciliarNotificacoes([], atual, 1000);
  const anterior = { ...ativa, id: 'meta:valor-ficticio', descricao: 'Dado fictício' };
  const historico = reconciliarNotificacoes([anterior], [], 2000);
  const campos = ['ativa', 'categoria', 'chave', 'lida', 'ultimaOcorrencia'];
  assert.ok(ativa);
  assert.ok(historico[0]);
  assert.deepEqual(Object.keys(ativa).sort(), campos);
  assert.deepEqual(Object.keys(historico[0]).sort(), campos);
});
