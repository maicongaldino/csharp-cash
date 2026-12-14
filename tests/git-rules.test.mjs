import test from 'node:test';
import assert from 'node:assert/strict';
import { validarCommit } from '../tools/git/validate-commit.mjs';

const branch = 'feature/CASH-0002';
const valido = '🔧 chore(repo): configurar hooks\n\nExplicar a alteração.\n\nRefs: CASH-0002';
const casos = [
  ['commit completo', valido, branch, true],
  ['CRLF', valido.replaceAll('\n', '\r\n'), branch, true],
  ['docs sem corpo', '📝 docs(brain): atualizar índice\n\nRefs: CASH-0002', branch, true],
  ['ajuste rápido', '📝 docs(brain): atualizar índice', 'docs/indice', true],
  ['sem emoji', valido.replace('🔧 ', ''), branch, false],
  ['tipo inválido', valido.replace('chore', 'outro'), branch, false],
  ['escopo ausente', valido.replace('(repo)', ''), branch, false],
  ['título longo', valido.replace('configurar hooks', 'a'.repeat(80)), branch, false],
  ['sem corpo', '🔧 chore(repo): configurar hooks\n\nRefs: CASH-0002', branch, false],
  ['ref incorreta', valido.replace('CASH-0002', 'CASH-0003'), branch, false],
  ['ref ausente', valido.replace('\n\nRefs: CASH-0002', ''), branch, false],
  ['ref duplicada', valido + '\nRefs: CASH-0002', branch, false],
  ['ref fora do final', valido + '\n\nOutro texto.', branch, false],
  ['sem parágrafo', valido.replace('\n\nRefs:', '\nRefs:'), branch, false],
  ['sem separação do título', valido.replace('\n\nExplicar', '\nExplicar'), branch, false],
];
for (const [nome, mensagem, ramo, aceito] of casos)
  test(nome, () => assert.equal(validarCommit(mensagem, ramo).length === 0, aceito));
