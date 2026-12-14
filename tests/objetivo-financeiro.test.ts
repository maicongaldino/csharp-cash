import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  calcularProjecaoObjetivo,
  calcularAporteParaPrazo,
  calcularProjecaoComAporte,
  marcosCruzados,
  calcularPercentualParaAporte,
} from '../src/app/shared/utils/objetivo-financeiro.util.js';

test('Objetivo_QuandoSimulaPercentuais_DeveArredondarPrazoParaCima', () => {
  for (const [percentual, meses] of [
    [5, 40],
    [10, 20],
    [15, 14],
    [20, 10],
    [25, 8],
  ]) {
    assert.equal(calcularProjecaoObjetivo(5000, 10000, 0, percentual).meses, meses);
  }
});

test('Objetivo_QuandoExisteSaldo_DeveUsarSomenteValorRegistradoNoProgresso', () => {
  assert.deepEqual(calcularProjecaoObjetivo(5000, 10000, 2500, 10), {
    estado: 'projetavel',
    restante: 7500,
    aporteMensal: 500,
    aporteFinal: 500,
    progresso: 25,
    meses: 15,
  });
});

test('Objetivo_QuandoSemMeta_DeveDistinguirAusenciaDeConquista', () => {
  assert.equal(calcularProjecaoObjetivo(5000, 0, 100, 10).estado, 'sem-objetivo');
  assert.equal(calcularProjecaoObjetivo(5000, 0, 100, 10).meses, null);
});

test('Objetivo_QuandoSaldoExcedeMeta_DeveConcluirSemRestante', () => {
  assert.deepEqual(calcularProjecaoObjetivo(0, 100, 150, 0), {
    estado: 'alcancado',
    restante: 0,
    aporteMensal: 0,
    aporteFinal: null,
    progresso: 100,
    meses: 0,
  });
});

test('Objetivo_QuandoAporteArredondaParaZero_DeveOmitirPrevisao', () => {
  assert.equal(calcularProjecaoObjetivo(0.01, 1, 0, 1).estado, 'sem-aporte');
  assert.equal(calcularProjecaoObjetivo(0.01, 1, 0, 1).meses, null);
});

test('Objetivo_QuandoPrazoDesejado_DeveArredondarAporteEmCentavosParaCima', () => {
  assert.equal(calcularAporteParaPrazo(10000, 0, 12), 833.34);
  assert.equal(calcularAporteParaPrazo(0.01, 0, 3), 0.01);
  assert.equal(calcularAporteParaPrazo(100, 150, 12), 0);
});

test('Objetivo_QuandoDadosInvalidos_DeveRejeitar', () => {
  for (const prazo of [0, -1, 1.5, Infinity, NaN]) {
    assert.throws(() => calcularAporteParaPrazo(100, 0, prazo));
  }
  assert.throws(() => calcularProjecaoObjetivo(100, -1, 0, 10));
  assert.throws(() => calcularProjecaoObjetivo(100, 1, 0, 101));
});

test('Objetivo_QuandoAporteDefinidoPeloPrazo_DeveProjetarSemPerderCentavos', () => {
  const aporte = calcularAporteParaPrazo(10000, 0, 12);
  const projecao = calcularProjecaoComAporte(10000, 0, aporte);
  assert.equal(projecao.meses, 12);
  assert.equal(projecao.aporteMensal, 833.34);
  assert.equal(projecao.aporteFinal, 833.26);
  assert.equal(calcularProjecaoComAporte(0.01, 0, 0.01).meses, 1);
});

test('Objetivo_QuandoAumentaSaldoReal_DeveIdentificarSomenteMarcosCruzados', () => {
  const anterior = {
    nomeObjetivoFinanceiro: 'R3',
    objetivoFinanceiro: 1000,
    dinheiroGuardadoAtual: 249.99,
  };
  const atual = { ...anterior, dinheiroGuardadoAtual: 750 };
  assert.deepEqual(marcosCruzados(anterior, atual), [25, 50, 75]);
  assert.deepEqual(marcosCruzados(atual, { ...atual, dinheiroGuardadoAtual: 1000 }), [100]);
  assert.deepEqual(marcosCruzados(anterior, { ...atual, objetivoFinanceiro: 500 }), []);
  assert.deepEqual(marcosCruzados(anterior, { ...atual, nomeObjetivoFinanceiro: 'Casa' }), []);
  assert.deepEqual(marcosCruzados(atual, anterior), []);
});

test('Objetivo_QuandoAplicaPrazo_DeveEncontrarMenorPercentualSuficiente', () => {
  assert.equal(calcularPercentualParaAporte(5000, 833.34), 16.7);
  assert.equal(calcularPercentualParaAporte(100, 100), 100);
  assert.equal(calcularPercentualParaAporte(100, 100.01), null);
  assert.equal(calcularPercentualParaAporte(0, 1), null);
  assert.equal(calcularPercentualParaAporte(100, 0), 0);
  assert.equal(calcularPercentualParaAporte(0.01, 0.01), 50);
  assert.throws(() => calcularPercentualParaAporte(100, -1));
});
