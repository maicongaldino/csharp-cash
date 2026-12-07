import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import {
  gravarBackupExterno,
  type DestinoDeBackup,
} from '../src/app/core/backup/gravacao-externa.js';

import {
  agendarBackup,
  backupPendente,
  validarAgendamento,
  eventoValido,
} from '../src/app/core/backup/agendamento-backup.js';

const blob = new Blob([new Uint8Array(128).fill(42)]);

function criarDestino(opcoes: {
  permissao?: PermissionState;
  falharEm?: 'write' | 'close';
  corromper?: boolean;
} = {}) {
  let salvo = new Blob([new Uint8Array(128).fill(7)]);
  let temporario: Blob | undefined;
  let abortado = false;
  const destino: DestinoDeBackup = {
    name: 'backup.db',
    async queryPermission() {
      return opcoes.permissao ?? 'granted';
    },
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

test('gravarBackupExterno_QuandoSemDestino_NaoDeveGerarSnapshot', async () => {
  const resultado = await gravarBackupExterno(null, async () => {
    assert.fail('Snapshot não deveria ser gerado');
  });
  assert.equal(resultado.estado, 'sem_destino');
});

test('gravarBackupExterno_QuandoPermissaoRevogada_NaoDeveGerarSnapshot', async () => {
  for (const permissao of ['denied', 'prompt'] as const) {
    const { destino } = criarDestino({ permissao });
    const resultado = await gravarBackupExterno(destino, async () => {
      assert.fail('Snapshot não deveria ser gerado');
    });
    assert.equal(resultado.estado, 'sem_permissao');
  }
});

test('gravarBackupExterno_QuandoConteudoConfirmado_DeveInformarGravacao', async () => {
  const { destino } = criarDestino();
  const resultado = await gravarBackupExterno(destino, async () => ({ blob }));
  assert.equal(resultado.estado, 'gravado');
  if (resultado.estado !== 'gravado') assert.fail('Gravação não confirmada');
  assert.equal(resultado.nome, 'backup.db');
  assert.equal(resultado.tamanhoBytes, 128);
});

test('gravarBackupExterno_QuandoFalhaNaEscrita_DeveAbortarEPreservarAnterior', async () => {
  for (const falharEm of ['write', 'close'] as const) {
    const controle = criarDestino({ falharEm });
    const anterior = await controle.salvo().arrayBuffer();
    await assert.rejects(gravarBackupExterno(controle.destino, async () => ({ blob })), /Falha/);
    assert.equal(controle.abortado(), true);
    assert.deepEqual(await controle.salvo().arrayBuffer(), anterior);
  }
});

test('gravarBackupExterno_QuandoConteudoDivergente_NaoDeveConfirmar', async () => {
  const { destino } = criarDestino({ corromper: true });
  await assert.rejects(
    gravarBackupExterno(destino, async () => ({ blob })),
    /conteúdo do arquivo salvo/,
  );
});

test('gravarBackupExterno_QuandoSnapshotIncompleto_DeveRejeitar', async () => {
  const { destino } = criarDestino();
  await assert.rejects(
    gravarBackupExterno(destino, async () => ({ blob: new Blob(['incompleto']) })),
    /incompleto/,
  );
});

test('agendarBackup_QuandoIntervaloAtivo_DeveCalcularProximaExecucao', () => {
  for (const intervalo of [1, 7, 30] as const) {
    const agendamento = agendarBackup(intervalo, 1000);
    assert.equal(agendamento.proximaExecucao, 1000 + intervalo * 86400000);
    assert.equal(backupPendente(agendamento, 1000), false);
    assert.equal(backupPendente(agendamento, 1000 + intervalo * 86400000), true);
  }
});

test('agendarBackup_QuandoDesativado_NaoDeveExecutar', () => {
  const agendamento = agendarBackup(0, 1000);
  assert.equal(agendamento.proximaExecucao, null);
  assert.equal(backupPendente(agendamento, Number.MAX_SAFE_INTEGER), false);
});

test('validarAgendamento_QuandoConfiguracaoInvalida_DeveDesativar', () => {
  for (const valor of [undefined, null, {}, { intervaloDias: 2, proximaExecucao: 0 }, { intervaloDias: 1, proximaExecucao: NaN }]) {
    assert.deepEqual(validarAgendamento(valor), agendarBackup(0, 0));
  }
  assert.deepEqual(validarAgendamento(agendarBackup(7, 1000)), agendarBackup(7, 1000));
});

test('eventoValido_QuandoDownloadSolicitado_DeveAceitarSemConfirmarGravacao', () => {
  const evento = { dataIso: new Date(1000).toISOString(), origem: 'download', estado: 'download_solicitado' };
  assert.equal(eventoValido(evento), true);
  assert.equal(eventoValido({ ...evento, dataIso: 'inválida' }), false);
});

test('gravarBackupExterno_QuandoPermissaoRevogadaDuranteSnapshot_NaoDeveEscrever', async () => {
  const controle = criarDestino();
  const anterior = await controle.salvo().arrayBuffer();
  let permissao: PermissionState = 'granted';
  const destino: DestinoDeBackup = {
    ...controle.destino,
    queryPermission: async () => permissao,
    async createWritable() {
      assert.fail('Não deveria iniciar escrita após revogação');
    },
  };
  const resultado = await gravarBackupExterno(destino, async () => {
    permissao = 'denied';
    return { blob };
  });
  assert.equal(resultado.estado, 'sem_permissao');
  assert.deepEqual(await controle.salvo().arrayBuffer(), anterior);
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
    revogar: () => { permissao = 'denied'; },
    falharEscrita: () => { falhar = true; },
  };
}

test('Backup_QuandoRotacionar_DeveManterCincoEDeduplicarSemExcluirOutrosArquivos', async () => {
  const chave = await importarSenhaBackup('senha de teste exclusiva');
  const controle = criarPastaTeste();
  const { pasta, arquivos } = controle;
  arquivos.set('arquivo-pessoal.txt', new Blob(['preservar']));
  let copias: CopiaAutomatica[] = [];
  const persistir = async (valor: CopiaAutomatica[]) => { copias = valor; };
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
  await assert.rejects(gravarCopiaAutomatica(pasta, snapshotFicticio(7), chave, copias, persistir), /Disco cheio/);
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
    await gravarCopiaAutomatica(pasta, snapshotFicticio(i), chave, copias, async valor => { copias = valor; });
  }
  const anteriores = [...arquivos.keys()];
  await assert.rejects(
    gravarCopiaAutomatica(pasta, snapshotFicticio(6), chave, copias, async () => { throw new Error('Falha no registro'); }),
    /Falha no registro/,
  );
  assert.ok(anteriores.every(nome => arquivos.has(nome)));
  assert.equal(arquivos.size, 6);
});
