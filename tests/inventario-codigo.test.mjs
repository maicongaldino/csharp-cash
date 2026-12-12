import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inventariar, referenciasFonte } from '../tools/qualidade/inventario.mjs';

test('Inventario_QuandoRotasLazyWorkerTemplateEEstilo_DevePreservarReferencias', () => {
  const arquivos = new Map([
    [
      'src/main.ts',
      "import './app'; import('./lazy'); new Worker(new URL('./sqlite.worker', import.meta.url));",
    ],
    [
      'src/app.ts',
      "import type { Tipo } from './modelo'; const config = {templateUrl:'./app.html', styleUrls:['./app.css']};",
    ],
    ['src/lazy.ts', 'export const lazy = true;'],
    ['src/sqlite.worker.ts', "import './persistencia';"],
    ['src/persistencia.ts', 'export const banco = 1;'],
    ['src/modelo.ts', 'export type Tipo = string;'],
    ['src/orfao.ts', 'export const orfao = true;'],
    ['src/app.html', '<div class="cash-ativa"></div>'],
    ['src/app.css', '.cash-ativa {}'],
    [
      'src/styles.css',
      "@import '@angular/material/prebuilt-themes/deeppurple-amber.css'; .cash-ativa {} .cash-antiga {}",
    ],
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
  assert.deepEqual(resultado.dependencias.find((d) => d.nome === '@angular/material').fonte, [
    'src/styles.css',
  ]);
  assert.deepEqual(resultado.dependencias.find((d) => d.nome === 'dexie').ferramentas, []);
  assert.deepEqual(resultado.dependencias.find((d) => d.nome === '@angular/build').configuracao, [
    'angular.json',
  ]);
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
  const manifesto = {
    devDependencies: {
      '@types/node': '1',
      tslib: '1',
      '@angular/cli': '1',
      '@angular/compiler-cli': '1',
    },
    scripts: { build: 'ng build' },
  };
  const lock = {
    packages: {
      'node_modules/@angular/cli': { bin: { ng: './bin/ng.js' } },
      'node_modules/@angular/build': { peerDependencies: { '@angular/compiler-cli': '^1' } },
      'node_modules/@angular/material': {
        peerDependencies: { '@angular/compiler-cli': '^1' },
        peerDependenciesMeta: { '@angular/compiler-cli': { optional: true } },
      },
    },
  };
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
  const caminhos = [
    'src/main.ts',
    'tools/spikes/sqlite/README.md',
    'tools/spikes/sqlite/index.html',
  ];
  const resultado = inventariar(arquivos, {}, {}, caminhos);
  assert.deepEqual(resultado.arquivosVersionados, caminhos);
  assert.deepEqual(resultado.scriptsHistoricos, caminhos.slice(1));
});

test('Inventario_QuandoExportacoesNomeadasEAlias_DeveDistinguirConsumo', () => {
  const arquivos = new Map([
    [
      'src/main.ts',
      "import { ativa as usada } from './modulo'; import('./lazy'); import * as n from './namespace';",
    ],
    ['src/modulo.ts', 'export const ativa = 1, antiga = 2; export type Tipo = string;'],
    ['src/lazy.ts', 'export const lazy = 1;'],
    ['src/namespace.ts', 'export const ativa = 1;'],
    ['tests/teste.test.ts', "import type { Tipo } from '../src/modulo.js';"],
  ]);
  assert.deepEqual(inventariar(arquivos, {}).exportacoesParaRevisar, [
    { caminho: 'src/modulo.ts', nome: 'antiga' },
  ]);
});

test('Inventario_QuandoFerramentasTemConsumidores_DeveDistinguirReferencias', () => {
  const arquivos = new Map([
    ['src/main.ts', 'export {};'],
    ['tools/raiz.mjs', "import './apoio.mjs';"],
    ['tools/apoio.mjs', 'export {};'],
    ['tools/manual.py', 'print(1)'],
    ['tools/orfao.mjs', 'export {};'],
    ['README.md', 'python tools/manual.py'],
    ['.githooks/commit-msg', 'node tools/raiz.mjs'],
  ]);
  const resultado = inventariar(arquivos, {
    scripts: { executar: 'node tools/raiz.mjs' },
  }).ferramentas;
  const registro = (p) => resultado.registros.find((r) => r.caminho === p);
  assert.deepEqual(registro('tools/raiz.mjs').comandos, ['executar']);
  assert.deepEqual(registro('tools/apoio.mjs').referencias, ['tools/raiz.mjs']);
  assert.deepEqual(registro('tools/manual.py').documentos, ['README.md']);
  assert.deepEqual(resultado.semReferenciaLiteral, ['tools/orfao.mjs']);
});

test('Inventario_QuandoFeatureDependeDeOutra_DeveSinalizarFronteira', () => {
  const arquivos = new Map([
    ['src/main.ts', "import './app/features/a/a';"],
    ['src/app/features/a/a.ts', "import '../b/b'; import '../../shared/modelo';"],
    ['src/app/features/b/b.ts', 'export {};'],
    ['src/app/shared/modelo.ts', 'export {};'],
  ]);
  assert.deepEqual(inventariar(arquivos, {}).fronteirasParaRevisar, [
    { origem: 'src/app/features/a/a.ts', alvo: 'src/app/features/b/b.ts' },
  ]);
});

test('Inventario_QuandoFolhasGlobaisELocais_DeveDistinguirArquivosOrfaos', () => {
  const arquivos = new Map([
    ['src/main.ts', "import './app';"],
    ['src/app.ts', "const config = { styleUrl: './app.css' };"],
    ['src/app.css', "@import './fragmento.css'; /* @import './orfao.css'; */"],
    ['src/fragmento.css', '.cash-fragmento {}'],
    ['src/styles.css', "@import url('./global.css');"],
    ['src/global.css', '.cash-global {}'],
    ['src/alternativa.css', '.cash-alternativa {}'],
    ['src/orfao.css', '.cash-orfa {}'],
    ['src/comentado.css', '/* @import "./orfao.css"; */'],
    [
      'angular.json',
      JSON.stringify({
        projects: {
          app: {
            architect: {
              build: {
                options: { styles: ['src/styles.css'] },
                configurations: {
                  alternativa: { styles: [{ input: 'src/alternativa.css', inject: false }] },
                },
              },
            },
          },
        },
      }),
    ],
  ]);
  const resultado = inventariar(arquivos, {});
  const referencias = referenciasFonte('src/app.css', arquivos.get('src/app.css'));
  assert.deepEqual(referencias, ['./fragmento.css']);
  assert.deepEqual(resultado.folhasCssParaRevisar, ['src/comentado.css', 'src/orfao.css']);
  assert.deepEqual(resultado.naoResolvidos, []);
});

test('Inventario_QuandoFolhaGlobalAusente_DeveRegistrarReferencia', () => {
  const arquivos = new Map([
    ['src/main.ts', 'export {};'],
    [
      'angular.json',
      JSON.stringify({
        projects: { app: { architect: { build: { options: { styles: ['src/ausente.css'] } } } } },
      }),
    ],
  ]);
  assert.deepEqual(inventariar(arquivos, {}).naoResolvidos, [
    { origem: 'angular.json', referencia: 'src/ausente.css' },
  ]);
});

test('Inventario_QuandoPostcssUsaPlugin_DeveReconhecerConfiguracao', () => {
  const arquivos = new Map([
    ['src/main.ts', 'export {};'],
    ['.postcssrc.json', '{"plugins":{"@tailwindcss/postcss":{}}}'],
  ]);
  const resultado = inventariar(arquivos, {
    devDependencies: { '@tailwindcss/postcss': '4.3.5' },
  });
  assert.deepEqual(resultado.dependencias[0].configuracao, ['.postcssrc.json']);
});
