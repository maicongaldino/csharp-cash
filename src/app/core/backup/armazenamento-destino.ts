import type { DestinoAutorizado } from './destino-de-backup';

const NOME_BANCO = 'csharp-cash-preferencias-backup';
const COLECAO = 'preferencias';
const CHAVE_DESTINO = 'destino';

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolver, rejeitar) => {
    const pedido = indexedDB.open(NOME_BANCO, 1);
    pedido.onupgradeneeded = () => {
      pedido.result.createObjectStore(COLECAO);
    };
    pedido.onerror = () => rejeitar(pedido.error);
    pedido.onsuccess = () => resolver(pedido.result);
  });
}

/** Confirma a transação, não apenas o sucesso da requisição individual. */
async function executar<T>(
  modo: IDBTransactionMode,
  operacao: (colecao: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const banco = await abrirBanco();
  try {
    return await new Promise<T>((resolver, rejeitar) => {
      const transacao = banco.transaction(COLECAO, modo);
      const pedido = operacao(transacao.objectStore(COLECAO));
      transacao.oncomplete = () => resolver(pedido.result);
      transacao.onabort = () => rejeitar(transacao.error ?? pedido.error);
      transacao.onerror = () => rejeitar(transacao.error ?? pedido.error);
    });
  } finally {
    banco.close();
  }
}

/** Persiste somente a referência ao destino, nunca dados financeiros. */
export async function salvarDestino(destino: DestinoAutorizado): Promise<void> {
  await executar('readwrite', (colecao) => colecao.put(destino, CHAVE_DESTINO));
}

export async function obterDestino(): Promise<DestinoAutorizado | null> {
  const destino: unknown = await executar('readonly', (colecao) => colecao.get(CHAVE_DESTINO));
  if (destino === undefined) return null;

  if (
    typeof FileSystemFileHandle === 'undefined' ||
    !(destino instanceof FileSystemFileHandle) ||
    !('queryPermission' in destino) ||
    typeof destino.queryPermission !== 'function' ||
    !('requestPermission' in destino) ||
    typeof destino.requestPermission !== 'function'
  ) {
    throw new Error('O destino salvo não é compatível com este navegador.');
  }
  return destino as DestinoAutorizado;
}

/** Desvincula a referência sem excluir ou alterar o arquivo externo. */
export async function removerDestino(): Promise<void> {
  await executar('readwrite', (colecao) => colecao.delete(CHAVE_DESTINO));
}
