import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solicitarLockExclusivo } from '../src/app/core/persistence/sqlite/sqlite-lock.js';

class LocksSimulados {
  private pedido?: () => void;
  ocupado = true;
  sinal?: AbortSignal;
  erroAbortado?: DOMException;
  readonly lock: Lock = { name: 'csharp-cash-sqlite', mode: 'exclusive' };

  request(
    nome: string,
    opcoes: LockOptions,
    executar: (lock: Lock | null) => unknown,
  ): Promise<unknown> {
    assert.equal(nome, this.lock.name);
    assert.notEqual(opcoes.steal, true);
    this.sinal = opcoes.signal;
    if (!this.ocupado) return Promise.resolve(executar(this.lock));
    if (opcoes.ifAvailable) return Promise.resolve(executar(null));
    return new Promise((resolver, rejeitar) => {
      const cancelar = () => {
        this.pedido = undefined;
        rejeitar(this.erroAbortado ?? opcoes.signal?.reason);
      };
      this.pedido = () => {
        opcoes.signal?.removeEventListener('abort', cancelar);
        resolver(executar(this.lock));
      };
      opcoes.signal?.addEventListener('abort', cancelar, { once: true });
    });
  }

  liberar(): void {
    this.ocupado = false;
    const pedido = this.pedido;
    this.pedido = undefined;
    pedido?.();
  }

  get gerenciador(): Pick<LockManager, 'request'> {
    return this as unknown as Pick<LockManager, 'request'>;
  }
}

test('LockSqlite_QuandoOcupacaoTransitoria_DeveAguardarExclusividade', async () => {
  const locks = new LocksSimulados();
  const recebidos: (Lock | null)[] = [];
  const pedido = solicitarLockExclusivo(
    locks.gerenciador,
    locks.lock.name,
    async (lock) => {
      recebidos.push(lock);
    },
    1000,
  );
  locks.liberar();
  await pedido;
  assert.deepEqual(recebidos, [locks.lock]);
});

test('LockSqlite_QuandoOutraAbaPermanece_DeveCancelarSemAdquirirDepois', async () => {
  const locks = new LocksSimulados();
  const recebidos: (Lock | null)[] = [];
  await solicitarLockExclusivo(
    locks.gerenciador,
    locks.lock.name,
    async (lock) => {
      recebidos.push(lock);
    },
    10,
  );
  assert.equal(locks.sinal?.aborted, true);
  locks.liberar();
  assert.deepEqual(recebidos, [null]);
});

test('LockSqlite_QuandoAdquirido_DeveCancelarPrazoSemInterromperOperacao', async () => {
  const locks = new LocksSimulados();
  locks.liberar();
  await solicitarLockExclusivo(
    locks.gerenciador,
    locks.lock.name,
    async (lock) => {
      assert.equal(lock, locks.lock);
      await new Promise<void>((resolver) => setTimeout(resolver, 30));
      assert.equal(locks.sinal?.aborted, false);
    },
    10,
  );
});

test('LockSqlite_QuandoOperacaoFalha_DevePropagarErroOriginal', async () => {
  const locks = new LocksSimulados();
  locks.liberar();
  const falha = new DOMException('Falha na abertura do banco', 'AbortError');
  await assert.rejects(
    solicitarLockExclusivo(
      locks.gerenciador,
      locks.lock.name,
      async (lock) => {
        assert.equal(lock, locks.lock);
        throw falha;
      },
      10,
    ),
    (erro) => erro === falha,
  );
});

test('LockSqlite_QuandoNavegadorRetornaAbortErrorDistinto_DeveIndicarOcupacao', async () => {
  const locks = new LocksSimulados();
  locks.erroAbortado = new DOMException('Pedido cancelado', 'AbortError');
  const recebidos: (Lock | null)[] = [];
  await solicitarLockExclusivo(
    locks.gerenciador,
    locks.lock.name,
    async (lock) => {
      recebidos.push(lock);
    },
    10,
  );
  assert.deepEqual(recebidos, [null]);
});
