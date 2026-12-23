import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { simularAvistaVsParcelado } from '../src/app/shared/utils/simulacao-parcelamento.util';

describe('Simulação À vista vs. Parcelado (CASH-0121)', () => {
  it('retorna estado inválido quando valor da compra é zero', () => {
    const r = simularAvistaVsParcelado({
      valorCompra: 0,
      descontoAvistaPercentual: 10,
      numeroParcelas: 10,
      rendimentoAnualPercentual: 10.5,
    });
    assert.equal(r.veredito, 'invalido');
    assert.equal(r.meses.length, 0);
  });

  it('favorece parcelado quando desconto à vista é 0% e há rendimento', () => {
    const r = simularAvistaVsParcelado({
      valorCompra: 3_500,
      descontoAvistaPercentual: 0,
      numeroParcelas: 10,
      rendimentoAnualPercentual: 10.5,
    });
    assert.equal(r.veredito, 'parcelado');
    assert.equal(r.descontoAvistaValor, 0);
    assert.ok(r.rendimentoTotalParcelado > 100);
    assert.equal(r.economiaLiquida, r.rendimentoTotalParcelado);
    assert.equal(r.meses.length, 10);
  });

  it('favorece à vista quando o desconto supera o rendimento do saldo parcelado', () => {
    const r = simularAvistaVsParcelado({
      valorCompra: 3_500,
      descontoAvistaPercentual: 8,
      numeroParcelas: 10,
      rendimentoAnualPercentual: 10.5,
    });
    assert.equal(r.veredito, 'avista');
    assert.equal(r.valorAvista, 3_220);
    assert.equal(r.descontoAvistaValor, 280);
    assert.ok(r.economiaLiquida > 0);
    assert.ok(r.descontoEquilibrioPercentual > 4 && r.descontoEquilibrioPercentual < 5.5);
  });

  it('identifica empate exato quando desconto e rendimento são zero', () => {
    const r = simularAvistaVsParcelado({
      valorCompra: 1_200,
      descontoAvistaPercentual: 0,
      numeroParcelas: 6,
      rendimentoAnualPercentual: 0,
    });
    assert.equal(r.veredito, 'empate');
    assert.equal(r.economiaLiquida, 0);
    assert.equal(r.descontoEquilibrioPercentual, 0);
  });

  it('mantém precisão em centavos na soma das parcelas e rendimentos mês a mês', () => {
    const r = simularAvistaVsParcelado({
      valorCompra: 1_000,
      descontoAvistaPercentual: 5,
      numeroParcelas: 3,
      rendimentoAnualPercentual: 12,
    });
    const somaParcelas = Number(
      r.meses.reduce((acc, item) => acc + item.parcelaPaga, 0).toFixed(2),
    );
    const somaRendimentos = Number(
      r.meses.reduce((acc, item) => acc + item.rendimentoMes, 0).toFixed(2),
    );
    assert.equal(somaParcelas, 1_000);
    assert.equal(somaRendimentos, r.rendimentoTotalParcelado);
  });

  it('trata corretamente 1 parcela com taxa positiva', () => {
    const r = simularAvistaVsParcelado({
      valorCompra: 2_000,
      descontoAvistaPercentual: 3,
      numeroParcelas: 1,
      rendimentoAnualPercentual: 10.5,
    });
    assert.equal(r.numeroParcelas, 1);
    assert.equal(r.meses.length, 1);
    assert.equal(r.veredito, 'avista');
  });
});
