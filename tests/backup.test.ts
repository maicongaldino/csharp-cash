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
