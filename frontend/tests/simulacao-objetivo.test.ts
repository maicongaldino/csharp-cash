import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatarMesAnoFuturo,
  formatarPrazoMeses,
  simularObjetivoFinanceiro,
} from '../src/app/shared/utils/simulacao-objetivo.util';

const DATA_BASE = new Date(2026, 11, 1); // Dezembro de 2026

describe('Simulação de objetivo financeiro (CASH-0120)', () => {
  it('retorna estado sem-objetivo quando a meta for zero', () => {
    const r = simularObjetivoFinanceiro({
      valorMeta: 0,
      valorGuardado: 500,
      aporteMensal: 300,
      rendimentoAnualPercentual: 10,
      dataBase: DATA_BASE,
    });
    assert.equal(r.estado, 'sem-objetivo');
    assert.equal(r.meses, null);
    assert.equal(r.evolucao.length, 0);
  });

  it('retorna estado alcancado quando o guardado já cobre a meta', () => {
    const r = simularObjetivoFinanceiro({
      valorMeta: 10_000,
      valorGuardado: 12_000,
      aporteMensal: 500,
      rendimentoAnualPercentual: 10,
      dataBase: DATA_BASE,
    });
    assert.equal(r.estado, 'alcancado');
    assert.equal(r.meses, 0);
    assert.equal(r.restante, 0);
    assert.equal(r.percentualGuardado, 100);
    assert.equal(r.prazoFormatado, 'Meta já alcançada');
  });

  it('retorna estado sem-aporte quando não há aporte nem rendimento sobre saldo', () => {
    const r = simularObjetivoFinanceiro({
      valorMeta: 15_000,
      valorGuardado: 2_000,
      aporteMensal: 0,
      rendimentoAnualPercentual: 0,
      dataBase: DATA_BASE,
    });
    assert.equal(r.estado, 'sem-aporte');
    assert.equal(r.meses, null);
  });

  it('calcula prazo exato sem rendimento compatível com centavos inteiros', () => {
    const r = simularObjetivoFinanceiro({
      valorMeta: 15_000,
      valorGuardado: 3_000,
      aporteMensal: 1_000,
      rendimentoAnualPercentual: 0,
      dataBase: DATA_BASE,
    });
    assert.equal(r.estado, 'projetavel');
    assert.equal(r.meses, 12);
    assert.equal(r.prazoFormatado, '1 ano');
    assert.equal(r.mesAnoConquista, 'Dezembro de 2027');
    assert.equal(r.totalAportado, 12_000);
    assert.equal(r.totalRendimentos, 0);
    assert.equal(r.saldoFinal, 15_000);
    assert.equal(r.evolucao.length, 12);
    assert.equal(r.evolucao[11].saldoAcumulado, 15_000);
  });

  it('reduz prazo com rendimento composto e calcula insight de aceleração +R$ 200', () => {
    const semRendimento = simularObjetivoFinanceiro({
      valorMeta: 30_000,
      valorGuardado: 5_000,
      aporteMensal: 1_000,
      rendimentoAnualPercentual: 0,
      dataBase: DATA_BASE,
    });
    const comRendimento = simularObjetivoFinanceiro({
      valorMeta: 30_000,
      valorGuardado: 5_000,
      aporteMensal: 1_000,
      rendimentoAnualPercentual: 10,
      dataBase: DATA_BASE,
    });

    assert.equal(comRendimento.estado, 'projetavel');
    assert.ok(comRendimento.meses !== null && semRendimento.meses !== null);
    assert.ok(comRendimento.meses < semRendimento.meses);
    assert.ok(comRendimento.totalRendimentos > 0);
    assert.ok(comRendimento.aceleracao !== null);
    assert.equal(comRendimento.aceleracao.incrementoMensal, 200);
    assert.equal(comRendimento.aceleracao.novoAporteMensal, 1_200);
    assert.ok(comRendimento.aceleracao.mesesEconomizados > 0);
  });

  it('respeita teto seguro de 50 anos (600 meses) para aportes muito baixos', () => {
    const r = simularObjetivoFinanceiro({
      valorMeta: 1_000_000,
      valorGuardado: 0,
      aporteMensal: 10,
      rendimentoAnualPercentual: 0,
      dataBase: DATA_BASE,
    });
    assert.equal(r.estado, 'prazo-longo');
    assert.equal(r.meses, null);
    assert.equal(r.prazoFormatado, 'Mais de 50 anos');
  });

  it('formata prazos e meses futuros corretamente em português', () => {
    assert.equal(formatarPrazoMeses(1), '1 mês');
    assert.equal(formatarPrazoMeses(5), '5 meses');
    assert.equal(formatarPrazoMeses(12), '1 ano');
    assert.equal(formatarPrazoMeses(16), '1 ano e 4 meses');
    assert.equal(formatarPrazoMeses(25), '2 anos e 1 mês');
    assert.equal(formatarMesAnoFuturo(new Date(2026, 11, 1), 16), 'Abril de 2028');
  });
});
