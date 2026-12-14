import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sugerirIncremento, incrementarVersao } from '../tools/publicacao/sugerir-versao.mjs';

test('Versao_QuandoGitmojiEDiferentesTipos_DeveUsarMaiorIncremento', () => {
  assert.equal(
    sugerirIncremento(['🐛 fix(ui): corrigir erro', '✨ feat(ui): criar tela']),
    'minor',
  );
  assert.equal(sugerirIncremento(['⚡ perf(sqlite): reduzir consultas']), 'patch');
  assert.equal(
    sugerirIncremento(['♻️ refactor(ui): reorganizar código\n\nBREAKING CHANGE: API incompatível']),
    'major',
  );
});

test('Versao_QuandoSomenteManutencao_DeveManterVersao', () => {
  assert.equal(
    sugerirIncremento([
      '📝 docs(ci): atualizar guia',
      '👷 ci(build): ajustar pipeline',
      '♻️ refactor(ui): simplificar',
    ]),
    'nenhum',
  );
  assert.equal(sugerirIncremento([]), 'nenhum');
});

test('Versao_QuandoCommitAmbiguo_DeveExigirRevisao', () => {
  assert.throws(() => sugerirIncremento(['mensagem sem padrão']), /revisão/i);
  assert.throws(() => sugerirIncremento(['⏪ revert(ui): reverter mudança']), /revisão/i);
});

test('Versao_QuandoIncrementar_DeveRespeitarSemVer', () => {
  assert.equal(incrementarVersao('0.1.9', 'patch'), '0.1.10');
  assert.equal(incrementarVersao('0.1.9', 'minor'), '0.2.0');
  assert.equal(incrementarVersao('0.1.9', 'major'), '1.0.0');
  assert.equal(incrementarVersao('0.1.9', 'nenhum'), '0.1.9');
  assert.throws(() => incrementarVersao('00.1.0', 'patch'), /inválid/i);
  assert.throws(() => incrementarVersao('0.1.0', 'auto'), /inválid/i);
});
