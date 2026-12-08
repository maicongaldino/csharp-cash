import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inventariar, referenciasFonte } from '../tools/qualidade/inventario.mjs';

test('Inventario_QuandoRotasLazyWorkerTemplateEEstilo_DevePreservarReferencias', () => {
  const arquivos = new Map([
    ['src/main.ts', "import './app'; import('./lazy'); new Worker(new URL('./sqlite.worker', import.meta.url));"],
    ['src/app.ts', "import type { Tipo } from './modelo'; const config = {templateUrl:'./app.html', styleUrls:['./app.css']};"],
    ['src/lazy.ts', "export const lazy = true;"],
    ['src/sqlite.worker.ts', "import './persistencia';"],
    ['src/persistencia.ts', 'export const banco = 1;'],
    ['src/modelo.ts', 'export type Tipo = string;'],
    ['src/orfao.ts', 'export const orfao = true;'],
    ['src/app.html', '<div class="cash-ativa"></div>'],
    ['src/app.css', '.cash-ativa {}'],
    ['src/styles.css', "@import '@angular/material/prebuilt-themes/deeppurple-amber.css'; .cash-ativa {} .cash-antiga {}"],
    ['angular.json', '{"builder":"@angular/build:application"}'],
    ['tools/spikes/sqlite/worker.mjs', "import Dexie from 'dexie';"],
  ]);
  const resultado = inventariar(arquivos, {
    dependencies: { '@angular/material': '1', dexie: '1' },
    devDependencies: { '@angular/build': '1' },
  });
  assert.deepEqual(resultado.modulosParaRevisar, ['src/orfao.ts']);
  assert.deepEqual(resultado.naoResolvidos, []);
  assert.ok(!resultado.cssSemReferenciaLiteral.includes('cash-ativa'));
  assert.ok(resultado.cssSemReferenciaLiteral.includes('cash-antiga'));
  assert.deepEqual(resultado.dependencias.find((d) => d.nome === '@angular/material').fonte, ['src/styles.css']);
  assert.deepEqual(resultado.dependencias.find((d) => d.nome === 'dexie').ferramentas, []);
  assert.deepEqual(resultado.dependencias.find((d) => d.nome === '@angular/build').configuracao, ['angular.json']);
  assert.deepEqual(resultado.scriptsHistoricos, ['tools/spikes/sqlite/worker.mjs']);
  assert.deepEqual(referenciasFonte('src/a.ts', "import('./b');"), ['./b']);
});
