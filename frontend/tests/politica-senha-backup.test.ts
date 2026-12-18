import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  exigirNovaSenhaBackup,
  novaSenhaBackupValida,
  requisitosSenhaBackup,
} from '../src/app/shared/utils/politica-senha-backup.js';
import { importarSenhaBackup } from '../src/app/core/backup/criptografia-backup.js';

test('NovaSenhaBackup_ExigeComprimentoERequisitos', () => {
  for (const senha of [
    '',
    'Curta1!',
    'semmaiuscula123456!',
    'SEM_MINUSCULA123456!',
    'SemNumeroExclusivo!',
    'SemSimbolo123456789',
    'A1!a'.repeat(257),
  ]) {
    assert.equal(novaSenhaBackupValida(senha, senha), false);
    assert.throws(() => exigirNovaSenhaBackup(senha, senha), /requisitos/);
  }
  const senha = 'Senha fictícia exclusiva 27!';
  assert.equal(novaSenhaBackupValida(senha, senha), true);
  assert.equal(
    requisitosSenhaBackup(senha).every((item) => item.atendido),
    true,
  );
  assert.throws(() => exigirNovaSenhaBackup(senha, senha + 'x'), /coincidem/);
  assert.doesNotThrow(() => exigirNovaSenhaBackup(senha, senha));
});

test('SenhaBackupAnterior_ContinuaImportavelSemNovaPolitica', async () => {
  const senha = 'senha antiga 12';
  assert.equal(novaSenhaBackupValida(senha, senha), false);
  assert.equal((await importarSenhaBackup(senha)).extractable, false);
});
