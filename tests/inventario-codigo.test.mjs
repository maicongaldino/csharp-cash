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

test('Inventario_QuandoWorkerNaoReferenciado_DeveSinalizarModulo', () => {
  const arquivos = new Map([
    ['src/main.ts', "new Worker(new URL('./ativo.worker', import.meta.url));"],
    ['src/ativo.worker.ts', 'export {};'],
    ['src/orfao.worker.ts', 'export {};'],
  ]);
  const resultado = inventariar(arquivos, {});
  assert.deepEqual(resultado.modulosParaRevisar, ['src/orfao.worker.ts']);
});

test('Inventario_QuandoDependenciasImplicitas_DeveRegistrarEvidencias', () => {
  const arquivos = new Map([
    ['src/main.ts', 'export {};'],
    ['tsconfig.json', '{"compilerOptions":{"types":["node"],"importHelpers":true}}'],
  ]);
  const manifesto = { devDependencies: { '@types/node': '1', tslib: '1', '@angular/cli': '1', '@angular/compiler-cli': '1' }, scripts: { build: 'ng build' } };
  const lock = { packages: {
    'node_modules/@angular/cli': { bin: { ng: './bin/ng.js' } },
    'node_modules/@angular/build': { peerDependencies: { '@angular/compiler-cli': '^1' } },
    'node_modules/@angular/material': { peerDependencies: { '@angular/compiler-cli': '^1' }, peerDependenciesMeta: { '@angular/compiler-cli': { optional: true } } },
  } };
  const resultado = inventariar(arquivos, manifesto, lock);
  const obter = (nome) => resultado.dependencias.find((d) => d.nome === nome);
  assert.deepEqual(obter('@types/node').configuracaoImplicita, ['tsconfig.json']);
  assert.deepEqual(obter('tslib').configuracaoImplicita, ['tsconfig.json']);
  assert.deepEqual(obter('@angular/cli').scriptsNpm, ['build']);
  assert.deepEqual(obter('@angular/compiler-cli').consumidoresLock, [
    { caminho: 'node_modules/@angular/build', tipo: 'peerDependencies', opcional: false },
    { caminho: 'node_modules/@angular/material', tipo: 'peerDependencies', opcional: true },
  ]);
});

test('Inventario_QuandoEstilosLocais_DeveIncluirClassesCandidatas', () => {
  const arquivos = new Map([
    ['src/main.ts', 'export {};'],
    ['src/app.css', '.cash-ativa {} .cash-local-antiga {}'],
    ['src/app.html', '<p class="cash-ativa"></p>'],
  ]);
  assert.deepEqual(inventariar(arquivos, {}).cssSemReferenciaLiteral, ['cash-local-antiga']);
});

test('Inventario_QuandoHistoricoPossuiArquivosNaoAnalisados_DeveListarTodos', () => {
  const arquivos = new Map([['src/main.ts', 'export {};']]);
  const caminhos = ['src/main.ts', 'tools/spikes/sqlite/README.md', 'tools/spikes/sqlite/index.html'];
  assert.deepEqual(inventariar(arquivos, {}, {}, caminhos).scriptsHistoricos, caminhos.slice(1));
});
