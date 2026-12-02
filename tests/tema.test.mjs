import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const tokens = new Map([...css.matchAll(/--([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(([, nome, cor]) => [nome, cor.toLowerCase()]));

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

test('Tema_QuandoAmethystGraphite_DeveRespeitarPaletaAprovada', () => {
  const esperado = {
    'fundo-aplicacao': '#101317',
    'fundo-navegacao': '#16191f',
    superficie: '#191e24',
    'borda-superficie': '#30343d',
    'acao-primaria': '#a78bfa',
    'texto-acao-primaria': '#191226',
    'fundo-selecao': '#302642',
    foco: '#c4b5fd',
    'cor-rosa': '#f472b6',
    texto: '#f4f5f6',
    'texto-secundario': '#9ba7b4',
  };
  for (const [nome, cor] of Object.entries(esperado)) assert.equal(tokens.get(nome), cor, nome);
});

test('Tema_QuandoTextoNormal_DeveAtenderContrasteAA', () => {
  for (const fundo of ['fundo-aplicacao', 'fundo-navegacao', 'superficie']) {
    for (const texto of ['texto', 'texto-secundario']) {
      assert.ok(contraste(texto, fundo) >= 4.5, texto + '/' + fundo);
    }
  }
  assert.ok(contraste('texto-acao-primaria', 'acao-primaria') >= 4.5);
  assert.ok(contraste('foco', 'fundo-selecao') >= 4.5);
});

test('Tema_QuandoIndicadorDeFoco_DeveContrastarComSuperficies', () => {
  for (const fundo of ['fundo-aplicacao', 'fundo-navegacao', 'superficie']) {
    assert.ok(contraste('foco', fundo) >= 3, fundo);
  }
});
