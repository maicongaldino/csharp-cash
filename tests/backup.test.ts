import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  gravarArquivoVerificado,
  type ArquivoDeBackupGravavel,
} from '../src/app/core/backup/gravacao-externa.js';

import { eventoValido } from '../src/app/core/backup/agendamento-backup.js';

const blob = new Blob([new Uint8Array(128).fill(42)]);

function criarDestino(
  opcoes: {
    falharEm?: 'write' | 'close';
    corromper?: boolean;
  } = {},
) {
  let salvo = new Blob([new Uint8Array(128).fill(7)]);
  let temporario: Blob | undefined;
  let abortado = false;
  const destino: ArquivoDeBackupGravavel = {
    async createWritable() {
      return {
        async write(dados) {
          if (opcoes.falharEm === 'write') throw new Error('Falha de escrita');
          temporario = dados;
        },
        async close() {
          if (opcoes.falharEm === 'close') throw new Error('Falha ao fechar');
          if (!temporario) throw new Error('Sem conteúdo');
          salvo = opcoes.corromper ? new Blob([new Uint8Array(128)]) : temporario;
        },
        async abort() {
          abortado = true;
          temporario = undefined;
        },
      };
    },
    async getFile() {
      return new File([salvo], 'backup.db');
    },
  };
  return { destino, abortado: () => abortado, salvo: () => salvo };
}

test('gravarArquivoVerificado_QuandoConteudoConfirmado_DeveInformarGravacao', async () => {
  const { destino } = criarDestino();
  const resultado = await gravarArquivoVerificado(destino, blob);
  assert.equal(resultado.name, 'backup.db');
  assert.deepEqual(await resultado.arrayBuffer(), await blob.arrayBuffer());
});

test('gravarArquivoVerificado_QuandoFalhaNaEscrita_DeveAbortarEPreservarAnterior', async () => {
  for (const falharEm of ['write', 'close'] as const) {
    const controle = criarDestino({ falharEm });
    const anterior = await controle.salvo().arrayBuffer();
    await assert.rejects(gravarArquivoVerificado(controle.destino, blob), /Falha/);
    assert.equal(controle.abortado(), true);
    assert.deepEqual(await controle.salvo().arrayBuffer(), anterior);
  }
});

test('gravarArquivoVerificado_QuandoConteudoDivergente_NaoDeveConfirmar', async () => {
  const { destino } = criarDestino({ corromper: true });
  await assert.rejects(gravarArquivoVerificado(destino, blob), /conteúdo do arquivo salvo/);
});

test('gravarArquivoVerificado_QuandoSnapshotIncompleto_DeveRejeitar', async () => {
  const { destino } = criarDestino();
  await assert.rejects(gravarArquivoVerificado(destino, new Blob(['incompleto'])), /incompleto/);
});

test('eventoValido_QuandoDownloadSolicitado_DeveAceitarSemConfirmarGravacao', () => {
  const evento = {
    dataIso: new Date(1000).toISOString(),
    origem: 'download',
    estado: 'download_solicitado',
  };
  assert.equal(eventoValido(evento), true);
  assert.equal(eventoValido({ ...evento, dataIso: 'inválida' }), false);
});

import {
  backupCriptografado,
  criarVerificadorBackup,
  criptografarBackup,
  descriptografarBackup,
  importarSenhaBackup,
  validarChaveBackup,
} from '../src/app/core/backup/criptografia-backup.js';
import {
  gravarCopiaAutomatica,
  type CopiaAutomatica,
  type PastaBackup,
} from '../src/app/core/backup/rotacao-backup.js';

function snapshotFicticio(valor = 1): ArrayBuffer {
  const bytes = new Uint8Array(512);
  bytes.set(new TextEncoder().encode('SQLite format 3\0'));
  bytes[18] = 1;
  bytes[19] = 1;
  bytes[100] = valor;
  return bytes.buffer;
}

test('Backup_QuandoPermissaoForRevogadaAntesDaEscrita_DevePreservarAPasta', async () => {
  const chave = await importarSenhaBackup('senha de teste exclusiva');
  const { pasta, arquivos } = criarPastaTeste();
  let consultas = 0;
  const resultado = await gravarCopiaAutomatica(
    { ...pasta, queryPermission: async () => (++consultas === 1 ? 'granted' : 'denied') },
    snapshotFicticio(),
    chave,
    [],
    async () => assert.fail('Não deveria registrar uma cópia sem permissão.'),
  );
  assert.equal(resultado.estado, 'sem_permissao');
  assert.equal(arquivos.size, 0);
});

test('Backup_QuandoCriptografar_DeveAutenticarERecuperarSnapshot', async () => {
  const chave = await importarSenhaBackup('senha de teste exclusiva');
  const snapshot = snapshotFicticio();
  const primeiro = await criptografarBackup(snapshot, chave);
  const segundo = await criptografarBackup(snapshot, chave);
  assert.equal(backupCriptografado(primeiro), true);
  assert.notDeepEqual(primeiro, segundo);
  assert.equal(primeiro.byteLength, snapshot.byteLength + 52);
  assert.deepEqual(await descriptografarBackup(primeiro, chave), snapshot);
  assert.deepEqual(await descriptografarBackup(segundo, chave), snapshot);
  const outra = await importarSenhaBackup('outra senha de teste');
  await assert.rejects(descriptografarBackup(primeiro, outra), /Senha incorreta/);
  for (const indice of [8, 24, primeiro.byteLength - 1]) {
    const modificado = primeiro.slice(0);
    const bytes = new Uint8Array(modificado);
    bytes[indice] ^= 1;
    await assert.rejects(descriptografarBackup(modificado, chave), /danificado/);
  }
  await assert.rejects(descriptografarBackup(primeiro.slice(0, 20), chave), /incompatível/);
  await assert.rejects(criptografarBackup(new ArrayBuffer(128), chave), /SQLite/);
  await assert.rejects(importarSenhaBackup('curta'), /12/);
});

test('Backup_QuandoDesbloquear_DeveValidarSenhaSemPersistirChave', async () => {
  const chave = await importarSenhaBackup('senha de teste exclusiva');
  assert.equal(chave.extractable, false);
  const verificador = await criarVerificadorBackup(chave);
  await validarChaveBackup(verificador, chave);
  await assert.rejects(
    validarChaveBackup(verificador, await importarSenhaBackup('senha de teste errada')),
    /Senha incorreta/,
  );
});

function criarPastaTeste() {
  const arquivos = new Map<string, Blob>();
  let permissao: PermissionState = 'granted';
  let falhar = false;
  const pasta: PastaBackup = {
    name: 'pasta fictícia',
    queryPermission: async () => permissao,
    async getFileHandle(nome, opcoes) {
      if (!arquivos.has(nome)) {
        if (!opcoes?.create) throw new DOMException('Ausente', 'NotFoundError');
        arquivos.set(nome, new Blob());
      }
      return {
        getFile: async () => new File([arquivos.get(nome) ?? new Blob()], nome),
        async createWritable() {
          let temporario: Blob | undefined;
          return {
            async write(dados: Blob) {
              if (falhar) throw new Error('Disco cheio');
              if (!(dados instanceof Blob)) throw new Error('Tipo inesperado');
              temporario = dados;
            },
            async close() {
              if (!temporario) throw new Error('Sem dados');
              arquivos.set(nome, temporario);
            },
            async abort() {},
          };
        },
      };
    },
    async removeEntry(nome) {
      arquivos.delete(nome);
    },
  };
  return {
    pasta,
    arquivos,
    revogar: () => {
      permissao = 'denied';
    },
    falharEscrita: () => {
      falhar = true;
    },
  };
}

test('Backup_QuandoRotacionar_DeveManterCincoEDeduplicarSemExcluirOutrosArquivos', async () => {
  const chave = await importarSenhaBackup('senha de teste exclusiva');
  const controle = criarPastaTeste();
  const { pasta, arquivos } = controle;
  arquivos.set('arquivo-pessoal.txt', new Blob(['preservar']));
  let copias: CopiaAutomatica[] = [];
  const persistir = async (valor: CopiaAutomatica[]) => {
    copias = valor;
  };
  for (let i = 1; i <= 6; i++) {
    assert.equal(
      (await gravarCopiaAutomatica(pasta, snapshotFicticio(i), chave, copias, persistir)).estado,
      'gravado',
    );
  }
  assert.equal(copias.length, 5);
  assert.equal(arquivos.size, 6);
  assert.ok(arquivos.has('arquivo-pessoal.txt'));
  assert.equal(
    (await gravarCopiaAutomatica(pasta, snapshotFicticio(6), chave, copias, persistir)).estado,
    'sem_alteracao',
  );
  const anteriores = [...arquivos.keys()];
  controle.falharEscrita();
  await assert.rejects(
    gravarCopiaAutomatica(pasta, snapshotFicticio(7), chave, copias, persistir),
    /Disco cheio/,
  );
  assert.deepEqual([...arquivos.keys()], anteriores);
  controle.revogar();
  assert.equal(
    (await gravarCopiaAutomatica(pasta, snapshotFicticio(8), chave, copias, persistir)).estado,
    'sem_permissao',
  );
  assert.deepEqual([...arquivos.keys()], anteriores);
});

test('Backup_QuandoRegistroFalhar_NaoDeveExcluirCopiasAnteriores', async () => {
  const chave = await importarSenhaBackup('senha de teste exclusiva');
  const { pasta, arquivos } = criarPastaTeste();
  let copias: CopiaAutomatica[] = [];
  for (let i = 1; i <= 5; i++) {
    await gravarCopiaAutomatica(pasta, snapshotFicticio(i), chave, copias, async (valor) => {
      copias = valor;
    });
  }
  const anteriores = [...arquivos.keys()];
  await assert.rejects(
    gravarCopiaAutomatica(pasta, snapshotFicticio(6), chave, copias, async () => {
      throw new Error('Falha no registro');
    }),
    /Falha no registro/,
  );
  assert.ok(anteriores.every((nome) => arquivos.has(nome)));
  assert.equal(arquivos.size, 6);
});
