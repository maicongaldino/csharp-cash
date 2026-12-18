import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const dados = JSON.parse(readFileSync(0, 'utf8'));
const { outputFiles } = await build({
  stdin: {
    contents: `
export {paraCentavos} from './src/app/shared/utils/monetario.util';
export {vencimentoNaCompetencia,fixoNaCompetencia,competenciaDoPagamento} from './src/app/shared/utils/vigencia-fixo.util';
export {calcularProjecaoObjetivo} from './src/app/shared/utils/objetivo-financeiro.util';
export {validarLimitesFinanceiros} from './src/app/core/persistence/sqlite/limites-financeiros';
export {cartaoAtivo} from './src/app/shared/utils/cartao.util';
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const api = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);
for (const v of dados.valores) assert.equal(api.paraCentavos(v.reais), v.centavos);
for (const t of dados.totais) {
  const soma = t.parcelas.reduce((a, b) => a + b, 0);
  const validar = () =>
    api.validarLimitesFinanceiros({ selectValue: (sql) => (sql.includes('COUNT(*)') ? 1 : soma) });
  if (t.total === null) assert.throws(validar, /precisão/);
  else {
    validar();
    assert.equal(soma, t.total);
  }
}
for (const m of dados.meses) {
  assert.equal(api.vencimentoNaCompetencia(dados.recorrencia, m.competencia), m.vencimento);
  assert.equal(api.fixoNaCompetencia(dados.recorrencia, m.competencia).valor, m.valor);
}
for (const p of dados.pagamentos) assert.equal(api.competenciaDoPagamento(p), p.esperado);
for (const c of dados.cartoes) assert.equal(api.cartaoAtivo(c), c.disponivel);
for (const o of dados.objetivos)
  assert.equal(
    api.calcularProjecaoObjetivo(o.renda, o.objetivo, o.saldo, o.percentual).meses,
    o.meses,
  );
console.log('Contratos financeiros Angular aprovados.');
