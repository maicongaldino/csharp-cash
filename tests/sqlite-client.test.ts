import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { ConfiguracaoRepository } from '../src/app/core/repositories/configuracao.repository.js';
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
  const operacao = cliente.executar([
    { sql: 'UPDATE configuracoes SET renda_mensal_centavos = 1', parametros: [] },
  ]);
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
    data: {
      id: worker.requisicoes[0].id,
      sucesso: false,
      codigo: 'falha',
      mensagem: 'Falha de escrita',
    },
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

test('SqliteClient_QuandoRespostasForaDeOrdem_DeveCorrelacionarRequisicoes', async () => {
  const worker = new WorkerSimulado();
  const cliente = new SqliteClient(worker as unknown as Worker, '/sqlite.mjs');
  const primeira = cliente.consultar({ sql: 'SELECT 1 AS valor', parametros: [] });
  const segunda = cliente.consultar({ sql: 'SELECT 2 AS valor', parametros: [] });
  worker.onmessage?.({
    data: { id: worker.requisicoes[1].id, sucesso: true, linhas: [{ valor: 2 }] },
  });
  worker.onmessage?.({
    data: { id: worker.requisicoes[0].id, sucesso: true, linhas: [{ valor: 1 }] },
  });
  assert.deepEqual(await primeira, [{ valor: 1 }]);
  assert.deepEqual(await segunda, [{ valor: 2 }]);
});

test('SqliteClient_QuandoRespostaDesconhecida_DevePreservarRequisicaoPendente', async () => {
  const worker = new WorkerSimulado();
  const cliente = new SqliteClient(worker as unknown as Worker, '/sqlite.mjs');
  const consulta = cliente.consultar({ sql: 'SELECT 1 AS valor', parametros: [] });
  const id = worker.requisicoes[0].id;
  worker.onmessage?.({ data: { id: id + 100, sucesso: true, linhas: [{ valor: 99 }] } });
  worker.onmessage?.({ data: { id, sucesso: true, linhas: [{ valor: 1 }] } });
  assert.deepEqual(await consulta, [{ valor: 1 }]);
});

test('ConfiguracaoRepository_QuandoSalvar_DeveEnviarValoresEmCentavos', async () => {
  const worker = new WorkerSimulado();
  const repository = new ConfiguracaoRepository(
    new SqliteClient(worker as unknown as Worker, '/sqlite.mjs'),
  );
  const gravacao = repository.salvar({
    rendaMensal: 1234.56,
    metaEconomiaPorcentagem: 37,
    dinheiroGuardadoAtual: 0.35,
    objetivoFinanceiro: 2000.01,
    nomeObjetivoFinanceiro: 'Minha R3',
  });
  const requisicao = worker.requisicoes[0];
  assert.equal(requisicao.tipo, 'executar');
  if (requisicao.tipo !== 'executar') throw new Error('Operação inesperada');
  assert.equal(requisicao.comandos.length, 1);
  assert.match(requisicao.comandos[0].sql, /UPDATE configuracoes/);
  assert.deepEqual(requisicao.comandos[0].parametros, [123456, 37, 35, 200001, 'Minha R3']);
  worker.onmessage?.({ data: { id: requisicao.id, sucesso: true, linhas: [] } });
  await gravacao;
});

test('ConfiguracaoRepository_QuandoMetaInvalida_DeveRejeitarSemEnviarComando', async () => {
  const worker = new WorkerSimulado();
  const repository = new ConfiguracaoRepository(
    new SqliteClient(worker as unknown as Worker, '/sqlite.mjs'),
  );
  await assert.rejects(
    repository.salvar({
      rendaMensal: 1000,
      metaEconomiaPorcentagem: 101,
      dinheiroGuardadoAtual: 0,
      objetivoFinanceiro: 2000,
      nomeObjetivoFinanceiro: '',
    }),
    /Meta de economia inválida/,
  );
  assert.equal(worker.requisicoes.length, 0);
});

test('ConfiguracaoRepository_QuandoGravacaoFalhar_DevePropagarFalha', async () => {
  const worker = new WorkerSimulado();
  const repository = new ConfiguracaoRepository(
    new SqliteClient(worker as unknown as Worker, '/sqlite.mjs'),
  );
  const gravacao = repository.salvar({
    rendaMensal: 1000,
    metaEconomiaPorcentagem: 10,
    dinheiroGuardadoAtual: 0,
    objetivoFinanceiro: 2000,
    nomeObjetivoFinanceiro: '',
  });
  const rejeicao = assert.rejects(gravacao, /Falha de gravação/);
  worker.onmessage?.({
    data: {
      id: worker.requisicoes[0].id,
      sucesso: false,
      codigo: 'falha',
      mensagem: 'Falha de gravação',
    },
  });
  await rejeicao;
  assert.equal(worker.encerrado, false);
});
