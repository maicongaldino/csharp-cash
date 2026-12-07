import { pastaAutorizada, type PastaAutorizada } from './destino-de-backup';
import { copiaAutomaticaValida, type CopiaAutomatica } from './rotacao-backup';
import { eventoValido, type EventoBackup } from './agendamento-backup';

const NOME_BANCO = 'csharp-cash-preferencias-backup';
const COLECAO = 'preferencias';
const CHAVE_PROTECAO = 'protecao-v1';

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((resolver, rejeitar) => {
    const pedido = indexedDB.open(NOME_BANCO, 1);
    pedido.onupgradeneeded = () => {
      pedido.result.createObjectStore(COLECAO);
    };
    pedido.onerror = () => rejeitar(pedido.error);
    let bloqueado = false;
    pedido.onblocked = () => {
      bloqueado = true;
      rejeitar(new Error('Preferências de backup bloqueadas por outra aba.'));
    };
    pedido.onsuccess = () => {
      if (bloqueado) pedido.result.close();
      else resolver(pedido.result);
    };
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

export interface PreferenciasBackup {
  destino: PastaAutorizada | null;
  automatico: boolean;
  lembretes: boolean;
  verificador: ArrayBuffer | null;
  copias: CopiaAutomatica[];
}

export function preferenciasIniciais(): PreferenciasBackup {
  return { destino: null, automatico: false, lembretes: true, verificador: null, copias: [] };
}

/** A configuração antiga de arquivo único nunca é reutilizada ou sobrescrita. */
export async function obterPreferenciasBackup(): Promise<PreferenciasBackup> {
  const valor: unknown = await executar('readonly', (colecao) => colecao.get(CHAVE_PROTECAO));
  if (typeof valor !== 'object' || valor === null) return preferenciasIniciais();
  const dados = valor as Partial<PreferenciasBackup>;
  const destino = pastaAutorizada(dados.destino) ? dados.destino : null;
  const verificador = dados.verificador instanceof ArrayBuffer ? dados.verificador : null;
  return {
    destino,
    automatico: !!destino && dados.automatico === true,
    lembretes: dados.lembretes !== false,
    verificador,
    copias:
      destino && Array.isArray(dados.copias) ? dados.copias.filter(copiaAutomaticaValida) : [],
  };
}

/** Guarda apenas referência, verificador cifrado e metadados de cópias confirmadas. */
export async function salvarPreferenciasBackup(dados: PreferenciasBackup): Promise<void> {
  await executar('readwrite', (colecao) => colecao.put(dados, CHAVE_PROTECAO));
}

export async function obterHistorico(): Promise<EventoBackup[]> {
  const valor: unknown = await executar('readonly', (colecao) => colecao.get('historico'));
  return Array.isArray(valor) ? valor.filter(eventoValido).slice(0, 20) : [];
}

export async function salvarHistorico(eventos: EventoBackup[]): Promise<void> {
  await executar('readwrite', (colecao) => colecao.put(eventos.slice(0, 20), 'historico'));
}
