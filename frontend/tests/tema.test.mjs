import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const configuracao = JSON.parse(readFileSync(new URL('../angular.json', import.meta.url), 'utf8'));
const estilos = configuracao.projects['csharp-cash'].architect.build.options.styles;
const css = estilos
  .map((arquivo) => readFileSync(new URL('../' + arquivo, import.meta.url), 'utf8'))
  .join('\n');
const cssEscuro = css.match(/:root\s*\{([\s\S]*?)\}/)?.[1] ?? '';
const cssClaro = css.match(/:root\[data-tema=["\']claro["\']\]\s*\{([\s\S]*?)\}/)?.[1] ?? '';
const tokens = new Map(
  [...cssEscuro.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(([, nome, cor]) => [
    nome,
    cor.toLowerCase(),
  ]),
);

function luminancia(cor) {
  assert.match(cor ?? '', /^#[0-9a-f]{6}$/);
  const canais = [1, 3, 5].map((i) => {
    const v = parseInt(cor.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
}

function contraste(a, b) {
  const valores = [luminancia(tokens.get(a)), luminancia(tokens.get(b))].sort((x, y) => y - x);
  return (valores[0] + 0.05) / (valores[1] + 0.05);
}

test('Tema_QuandoObsidianViolet_DeveRespeitarPaletaAprovada', () => {
  const esperado = {
    'fundo-aplicacao': '#121214',
    'fundo-navegacao': '#19191c',
    superficie: '#202024',
    'borda-superficie': '#333338',
    'borda-controle': '#777780',
    'acao-primaria': '#b69af7',
    'texto-acao-primaria': '#20152f',
    'fundo-selecao': '#30283e',
    foco: '#b69af7',
    'cor-rosa': '#dfa0c1',
    texto: '#f3f3f5',
    'texto-secundario': '#a6a6af',
    'cor-sucesso': '#6ee7b7',
    'cor-erro': '#fda4af',
    'cor-atencao': '#fbbf24',
    'superficie-elevada': '#29292e',
    'cor-turquesa': '#2dd4bf',
  };
  for (const [nome, cor] of Object.entries(esperado)) assert.equal(tokens.get(nome), cor, nome);
});

test('Tema_QuandoTextoNormal_DeveAtenderContrasteAA', () => {
  for (const fundo of ['fundo-aplicacao', 'fundo-navegacao', 'superficie', 'superficie-elevada']) {
    for (const texto of ['texto', 'texto-secundario', 'texto-acao-secundaria']) {
      assert.ok(contraste(texto, fundo) >= 4.5, texto + '/' + fundo);
    }
  }
  assert.ok(contraste('texto-acao-primaria', 'acao-primaria') >= 4.5);
  assert.ok(contraste('foco', 'fundo-selecao') >= 4.5);
});

test('Tema_QuandoIndicadorDeFoco_DeveContrastarComSuperficies', () => {
  for (const fundo of ['fundo-aplicacao', 'fundo-navegacao', 'superficie', 'superficie-elevada']) {
    assert.ok(contraste('foco', fundo) >= 3, fundo);
    assert.ok(contraste('borda-controle', fundo) >= 3, 'borda/' + fundo);
  }
});

const tokensClaro = new Map(
  [...cssClaro.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(([, nome, cor]) => [
    nome,
    cor.toLowerCase(),
  ]),
);

test('Tema_QuandoClaro_DevePreservarPaletaEContrasteAA', () => {
  assert.equal(tokensClaro.get('fundo-aplicacao'), '#e3e4ec');
  assert.equal(tokensClaro.get('fundo-navegacao'), '#dcdee8');
  assert.equal(tokensClaro.get('superficie'), '#eff0f5');
  assert.equal(tokensClaro.get('borda-superficie'), '#c8cad6');
  assert.equal(tokensClaro.get('borda-controle'), '#646575');
  assert.equal(tokensClaro.get('acao-primaria'), '#5b32b3');
  assert.equal(tokensClaro.get('texto-acao-primaria'), '#f8f7fc');
  assert.equal(tokensClaro.get('fundo-selecao'), '#dfd7f2');
  assert.equal(tokensClaro.get('foco'), '#5b32b3');
  assert.equal(tokensClaro.get('cor-rosa'), '#9c326b');
  assert.equal(tokensClaro.get('cor-turquesa'), '#0a6c66');
  assert.equal(tokensClaro.get('texto'), '#1a1a22');
  assert.equal(tokensClaro.get('texto-secundario'), '#4d4e5c');
  assert.equal(tokensClaro.get('cor-sucesso'), '#145c3e');
  assert.equal(tokensClaro.get('cor-erro'), '#9c183c');
  assert.equal(tokensClaro.get('cor-atencao'), '#734900');
  assert.equal(tokensClaro.get('texto-acao-secundaria'), '#0b5d56');
  assert.equal(tokensClaro.get('superficie-elevada'), '#e5e6ef');
  const verificar = (a, b, minimo) => {
    const valores = [luminancia(tokensClaro.get(a)), luminancia(tokensClaro.get(b))].sort(
      (x, y) => y - x,
    );
    assert.ok((valores[0] + 0.05) / (valores[1] + 0.05) >= minimo, a + '/' + b);
  };
  for (const fundo of ['fundo-aplicacao', 'fundo-navegacao', 'superficie', 'superficie-elevada']) {
    verificar('texto', fundo, 4.5);
    verificar('texto-secundario', fundo, 4.5);
    verificar('texto-acao-secundaria', fundo, 4.5);
    verificar('foco', fundo, 3);
    verificar('borda-controle', fundo, 3);
  }
  verificar('texto-acao-primaria', 'acao-primaria', 4.5);
  verificar('foco', 'fundo-selecao', 4.5);
});

test('Estilos_QuandoProjetoAngular_DeveUsarCssNasFolhasProprias', () => {
  const projeto = configuracao.projects['csharp-cash'];
  assert.equal(projeto.architect.build.options.inlineStyleLanguage, 'css');
  assert.equal(projeto.schematics['@schematics/angular:component'].style, 'css');
  assert.ok(estilos.length > 0);
  assert.ok(estilos.every((arquivo) => arquivo.endsWith('.css')));
  const arquivos = readdirSync(new URL('../src', import.meta.url), { recursive: true });
  const folhasNaoPermitidas = arquivos.filter((arquivo) => /\.(?:scss|sass|less)$/.test(arquivo));
  assert.deepEqual(folhasNaoPermitidas, []);
});

test('Estilos_QuandoTailwind4_DeveLimitarFontesEPreservarCoresUtilitarias', () => {
  assert.ok(css.includes("@import 'tailwindcss' source(none);"));
  for (const fonte of ['./app', './index.html', './main.ts']) {
    assert.ok(css.includes("@source '" + fonte + "';"));
  }
  assert.ok(css.includes('--color-amber-200: #fde68a;'));
  assert.ok(css.includes('--color-emerald-300: #6ee7b7;'));
});

test('Estilos_QuandoTailwind4_DevePreservarTipografiaEEspacamentoHomologados', () => {
  assert.ok(css.includes('--font-sans: ui-sans-serif, system-ui, sans-serif'));
  assert.ok(css.includes("@source not inline('space-y-{1,2,3,4,6} divide-y divide-slate-700');"));
  for (const tamanho of [1, 2, 3, 4, 6]) {
    assert.ok(css.includes('.space-y-' + tamanho + ' > :not([hidden]) ~ :not([hidden])'));
  }
  assert.ok(css.includes('.divide-y > :not([hidden]) ~ :not([hidden])'));
});
