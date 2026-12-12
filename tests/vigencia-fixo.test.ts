import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fixoNaCompetencia,
  prepararVersaoFixo,
  competenciaDoPagamento,
  recorrenciaEncerrada,
  vigenteNaCompetencia,
  vencimentoNaCompetencia,
} from '../src/app/shared/utils/vigencia-fixo.util';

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
  assert.equal(
    competenciaDoPagamento({ origemFixoId: 'f', data: '2026-03-05', competenciaFixo: '2026-02' }),
    '2026-02',
  );
  assert.equal(competenciaDoPagamento({ origemFixoId: 'f', data: '2026-03-05' }), '2026-03');
  assert.equal(competenciaDoPagamento({ data: '2026-03-05' }), undefined);
});

const conta = {
  id: 'f',
  descricao: 'Internet',
  valor: 100,
  diaVencimento: 5,
  categoria: 'Casa',
  metodoPagamento: 'PIX',
  vigenteDesde: '2026-01',
};

test('Versao_QuandoReajuste_DevePreservarCondicoesAnterioresEId', () => {
  const { atualizado, anterior } = prepararVersaoFixo(
    conta,
    { ...conta, valor: 130, diaVencimento: 15, metodoPagamento: 'DINHEIRO' },
    '2026-04',
    '2026-03',
  );
  assert.equal(anterior?.vigenteAte, '2026-03');
  assert.equal(fixoNaCompetencia(atualizado, '2026-03')?.valor, 100);
  assert.equal(fixoNaCompetencia(atualizado, '2026-03')?.diaVencimento, 5);
  assert.equal(fixoNaCompetencia(atualizado, '2026-03')?.metodoPagamento, 'PIX');
  assert.equal(fixoNaCompetencia(atualizado, '2026-04')?.valor, 130);
  assert.equal(fixoNaCompetencia(atualizado, '2026-04')?.id, 'f');
  assert.equal(fixoNaCompetencia(atualizado, '2025-12'), undefined);
  assert.equal(fixoNaCompetencia(conta, '2026-04')?.valor, 100);
});

test('Versao_QuandoLegadoEncerrado_DevePreservarInicioDesconhecidoELacuna', () => {
  const legado = { ...conta, vigenteDesde: undefined, vigenteAte: '2025-12' };
  const { atualizado, anterior } = prepararVersaoFixo(
    legado,
    { ...legado, vigenteAte: undefined },
    '2026-03',
    '2026-03',
  );
  assert.equal(anterior?.vigenteDesde, undefined);
  assert.equal(anterior?.vigenteAte, '2025-12');
  assert.equal(fixoNaCompetencia(atualizado, '2025-12')?.valor, 100);
  assert.equal(fixoNaCompetencia(atualizado, '2026-01'), undefined);
  assert.equal(fixoNaCompetencia(atualizado, '2026-03')?.valor, 100);
});

test('Versao_QuandoRetroativaOuAnteriorAAgendamento_DeveRejeitar', () => {
  assert.throws(() => prepararVersaoFixo(conta, conta, '2026-02', '2026-03'));
  const { atualizado } = prepararVersaoFixo(conta, conta, '2026-05', '2026-03');
  assert.throws(() => prepararVersaoFixo(atualizado, conta, '2026-04', '2026-03'));
  const revisado = prepararVersaoFixo(atualizado, { ...conta, valor: 150 }, '2026-05', '2026-03');
  assert.equal(revisado.anterior, undefined);
  assert.equal(revisado.atualizado.historico?.length, 1);
  const novo = prepararVersaoFixo(
    revisado.atualizado,
    { ...conta, valor: 160 },
    '2026-07',
    '2026-03',
  );
  assert.equal(fixoNaCompetencia(novo.atualizado, '2026-04')?.valor, 100);
  assert.equal(fixoNaCompetencia(novo.atualizado, '2026-06')?.valor, 150);
  assert.equal(fixoNaCompetencia(novo.atualizado, '2026-07')?.valor, 160);
});
