import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { calcularInsights } from '../src/app/core/services/insights-financeiros.js';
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
  entrada.fixos.push({ id: 'f', descricao: 'Internet', valor: 100, diaVencimento: 2, categoria: 'Casa', metodoPagamento: 'PIX' });
  const hoje = new Date(2026, 11, 2);
  assert.equal(calcularInsights(entrada, hoje)[0]?.rota, 'fixos');
  entrada.transacoes.push({ id: 't', descricao: 'Internet', valor: 100, data: '2026-12-02', tipo: 'despesa', categoria: 'Casa', metodoPagamento: 'PIX', origemFixoId: 'f' });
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
