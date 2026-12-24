import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { simularRaioXOrcamento } from '../src/app/shared/utils/simulacao-orcamento.util';

describe('Simulação Raio-X do Orçamento (CASH-0122)', () => {
  it('retorna sem-renda quando a renda mensal é zero', () => {
    const r = simularRaioXOrcamento({
      rendaMensal: 0,
      gastosFixos: 1_500,
      metaEconomiaPercentual: 20,
    });
    assert.equal(r.saude, 'sem-renda');
    assert.equal(r.livreMensal, 0);
    assert.equal(r.economiaAnual, 0);
  });

  it('classifica como equilibrado quando fixos <= 50% e há folga positiva', () => {
    const r = simularRaioXOrcamento({
      rendaMensal: 6_000,
      gastosFixos: 3_000, // 50% exatos
      metaEconomiaPercentual: 20, // 1.200
    });
    assert.equal(r.saude, 'equilibrado');
    assert.equal(r.percentualFixos, 50);
    assert.equal(r.metaEconomiaValor, 1_200);
    assert.equal(r.livreMensal, 1_800);
    assert.equal(r.economiaAnual, 14_400);
    assert.ok(r.livreSemanal > 415 && r.livreSemanal < 416);
    assert.equal(r.reducaoFixosSugerida, 0);
  });

  it('classifica como atencao quando fixos ficam entre 50% e 70%', () => {
    const r = simularRaioXOrcamento({
      rendaMensal: 5_000,
      gastosFixos: 3_000, // 60%
      metaEconomiaPercentual: 20, // 1.000
    });
    assert.equal(r.saude, 'atencao');
    assert.equal(r.percentualFixos, 60);
    assert.equal(r.livreMensal, 1_000);
    assert.equal(r.reducaoFixosSugerida, 500);
  });

  it('classifica como atencao quando fixos atingem 70% com sobra positiva', () => {
    const r = simularRaioXOrcamento({
      rendaMensal: 4_000,
      gastosFixos: 2_800, // 70%
      metaEconomiaPercentual: 10, // 400
    });
    assert.equal(r.saude, 'atencao');
    assert.equal(r.livreMensal, 800);
    assert.equal(r.reducaoFixosSugerida, 800);
  });

  it('classifica como critico quando fixos + meta ultrapassam a renda', () => {
    const r = simularRaioXOrcamento({
      rendaMensal: 4_000,
      gastosFixos: 3_500,
      metaEconomiaPercentual: 20, // 800 -> total 4.300
    });
    assert.equal(r.saude, 'critico');
    assert.equal(r.livreMensal, -300);
    assert.equal(r.excedenteMensal, 300);
    assert.equal(r.reducaoFixosSugerida, 1_500);
  });

  it('suporta meta de economia 0% mantendo soma visual da barra em 100%', () => {
    const r = simularRaioXOrcamento({
      rendaMensal: 5_000,
      gastosFixos: 2_000,
      metaEconomiaPercentual: 0,
    });
    assert.equal(r.saude, 'equilibrado');
    assert.equal(r.metaEconomiaValor, 0);
    assert.equal(r.economiaAnual, 0);
    assert.equal(r.barraFixosPct, 40);
    assert.equal(r.barraMetaPct, 0);
    assert.equal(r.barraLivrePct, 60);
  });
});
