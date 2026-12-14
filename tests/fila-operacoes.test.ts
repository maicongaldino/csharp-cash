import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { FilaOperacoes } from '../src/app/core/utils/fila-operacoes.js';

test('Fila_QuandoOperacoesConcorrentes_DeveExecutarEmOrdem', async () => {
  const fila = new FilaOperacoes();
  const ordem: string[] = [];
  let liberar!: () => void;
  const espera = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  const primeira = fila.executar(async () => {
    ordem.push('início');
    await espera;
    ordem.push('fim');
    return 1;
  });
  const segunda = fila.executar(async () => {
    ordem.push('segunda');
    return 2;
  });
  await Promise.resolve();
  assert.deepEqual(ordem, ['início']);
  liberar();
  await fila.aguardarPendencias();
  assert.deepEqual(await Promise.all([primeira, segunda]), [1, 2]);
  assert.deepEqual(ordem, ['início', 'fim', 'segunda']);
});

test('Fila_QuandoOperacaoFalha_DevePropagarFalhaESeguirFila', async () => {
  const fila = new FilaOperacoes();
  const falha = fila.executar(async () => {
    throw new Error('Falha');
  });
  const sucesso = fila.executar(async () => 'ok');
  await assert.rejects(falha, /Falha/);
  assert.equal(await sucesso, 'ok');
  await assert.doesNotReject(fila.aguardarPendencias());
});
