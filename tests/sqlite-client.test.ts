import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { SqliteClient } from '../src/app/core/persistence/sqlite/sqlite-client.js';
import type {
  RequisicaoSqlite,
  RespostaSqlite,
} from '../src/app/core/persistence/sqlite/sqlite-protocol.model.js';

class WorkerSimulado {
  onmessage?: (evento: { data: RespostaSqlite }) => void;
  onerror?: () => void;
  onmessageerror?: () => void;
  encerrado = false;
  readonly requisicoes: RequisicaoSqlite[] = [];

  postMessage(requisicao: RequisicaoSqlite): void {
    this.requisicoes.push(requisicao);
  }

  terminate(): void {
    this.encerrado = true;
  }
}

test('SqliteClient_QuandoWorkerFalhar_DeveRejeitarPendenciasENotificar', async () => {
  const worker = new WorkerSimulado();
  let mensagem = '';
  const cliente = new SqliteClient(worker as unknown as Worker, '/sqlite.mjs', (texto) => {
    mensagem = texto;
  });
  const operacao = cliente.executar([{ sql: 'UPDATE configuracoes SET renda_mensal_centavos = 1', parametros: [] }]);
  const consulta = cliente.consultar({ sql: 'SELECT 1', parametros: [] });
  const rejeicoes = Promise.all([
    assert.rejects(operacao, /Worker/),
    assert.rejects(consulta, /Worker/),
  ]);
  worker.onerror?.();
  await rejeicoes;
  assert.equal(worker.encerrado, true);
  assert.match(mensagem, /Worker/);
  await assert.rejects(cliente.consultar({ sql: 'SELECT 1', parametros: [] }), /encerrada/);
});

test('SqliteClient_QuandoComandoRejeitado_DeveManterConexao', async () => {
  const worker = new WorkerSimulado();
  const cliente = new SqliteClient(worker as unknown as Worker, '/sqlite.mjs');
  const operacao = cliente.executar([{ sql: 'SQL inválido', parametros: [] }]);
  const rejeicao = assert.rejects(operacao, /Falha de escrita/);
  worker.onmessage?.({
    data: { id: worker.requisicoes[0].id, sucesso: false, codigo: 'falha', mensagem: 'Falha de escrita' },
  });
  await rejeicao;
  assert.equal(worker.encerrado, false);
  const consulta = cliente.consultar({ sql: 'SELECT 1 AS valor', parametros: [] });
  worker.onmessage?.({
    data: { id: worker.requisicoes[1].id, sucesso: true, linhas: [{ valor: 1 }] },
  });
  assert.deepEqual(await consulta, [{ valor: 1 }]);
  const fim = cliente.encerrar();
  worker.onmessage?.({ data: { id: worker.requisicoes[2].id, sucesso: true, linhas: [] } });
  await fim;
  assert.equal(worker.encerrado, true);
});
