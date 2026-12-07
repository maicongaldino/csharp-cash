import { test } from 'node:test';
import assert from 'node:assert/strict';
import { competenciaDoPagamento, recorrenciaEncerrada, vigenteNaCompetencia, vencimentoNaCompetencia } from '../src/app/shared/utils/vigencia-fixo.util';

test('ajusta vencimento em fevereiro comum e bissexto', () => {
  assert.equal(vencimentoNaCompetencia({ diaVencimento: 31 }, '2027-02'), '2027-02-28');
  assert.equal(vencimentoNaCompetencia({ diaVencimento: 31 }, '2028-02'), '2028-02-29');
});
test('mantém última competência e encerra somente após o último vencimento', () => {
  const fixo = { diaVencimento: 15, vigenteAte: '2027-01' };
  assert.equal(recorrenciaEncerrada(fixo, '2027-01-15'), false);
  assert.equal(recorrenciaEncerrada(fixo, '2027-01-16'), true);
  assert.equal(vigenteNaCompetencia(fixo, '2027-01'), true);
  assert.equal(vigenteNaCompetencia(fixo, '2027-02'), false);
});
test('recorrência sem término continua vigente', () => {
  assert.equal(recorrenciaEncerrada({ diaVencimento: 31 }, '2099-12-31'), false);
  assert.equal(vigenteNaCompetencia({}, '2099-12'), true);
});


test('vigência inicial e final são inclusivas e legado não inventa início', () => {
  const fixo = { vigenteDesde: '2026-12', vigenteAte: '2027-02' };
  assert.equal(vigenteNaCompetencia(fixo, '2026-11'), false);
  assert.equal(vigenteNaCompetencia(fixo, '2026-12'), true);
  assert.equal(vigenteNaCompetencia(fixo, '2027-02'), true);
  assert.equal(vigenteNaCompetencia(fixo, '2027-03'), false);
  assert.equal(vigenteNaCompetencia({ vigenteAte: '2027-02' }, '2020-01'), true);
});

test('Competencia_QuandoPagamentoAntecipadoOuAtrasado_DevePreservarReferencia', () => {
  assert.equal(competenciaDoPagamento({ origemFixoId: 'f', data: '2026-03-05', competenciaFixo: '2026-02' }), '2026-02');
  assert.equal(competenciaDoPagamento({ origemFixoId: 'f', data: '2026-03-05' }), '2026-03');
  assert.equal(competenciaDoPagamento({ data: '2026-03-05' }), undefined);
});
