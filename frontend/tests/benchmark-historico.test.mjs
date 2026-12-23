import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerOpcoesBenchmark } from '../tools/testes/benchmark-historico.mjs';

test('Benchmark histórico só executa com opção explícita e volume previsto', () => {
  assert.equal(lerOpcoesBenchmark([]), null);
  assert.equal(lerOpcoesBenchmark(['--demonstracao', '--axe']), null);
  for (const total of [1000, 10000, 50000, 100000]) {
    assert.deepEqual(lerOpcoesBenchmark(['--benchmark-historico=' + total]), { total, cpu: 1 });
    assert.deepEqual(lerOpcoesBenchmark(['--benchmark-historico=' + total, '--cpu=4']), {
      total,
      cpu: 4,
    });
  }
});

test('Benchmark histórico rejeita opções inválidas e combinação com auditoria', () => {
  for (const args of [
    ['--cpu=4'],
    ['--benchmark-historico'],
    ['--benchmark-historico=999'],
    ['--benchmark-historico=1000000'],
    ['--benchmark-historico=1000', '--cpu=0'],
    ['--benchmark-historico=1000', '--cpu=4', '--cpu=1'],
    ['--benchmark-historico=1000', '--benchmark-historico=10000'],
    ['--benchmark-historico=1000', '--demonstracao'],
    ['--benchmark-historico=1000', '--axe'],
  ]) {
    assert.throws(() => lerOpcoesBenchmark(args));
  }
});
