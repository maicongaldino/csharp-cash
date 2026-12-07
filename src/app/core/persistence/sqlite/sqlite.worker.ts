import { aplicarMigrations, precisaBackupAntesDeMigrar } from './migrations/migrations';
import { validarLimitesFinanceiros } from './limites-financeiros';
import { criarCopiaDeSeguranca } from './backup-seguranca';
import {
  prepararRestauracao,
  restaurarRegistros,
  validarArquivoSqlite,
  validarBancoRestauracao,
} from './restauracao';
import type {
  ComandoSql,
  LinhaSql,
  RequisicaoSqlite,
  RespostaSqlite,
  ValorSql,
} from './sqlite-protocol.model';

interface BancoSqlite {
  exec(comando: string | { sql: string; bind: ValorSql[] }): unknown;
  selectValue(sql: string): unknown;
  selectObjects(sql: string, parametros: ValorSql[]): LinhaSql[];
  transaction<T>(operacao: () => T): T;
  close(): void;
}

interface PoolSqlite {
  OpfsSAHPoolDb: new (nome: string) => BancoSqlite;
  exportFile(nome: string): Uint8Array;
  importDb(nome: string, arquivo: ArrayBuffer): number;
  unlink(nome: string): boolean;
  reserveMinimumCapacity(minimo: number): Promise<number>;
  pauseVfs(): unknown;
}

interface ModuloSqlite {
  installOpfsSAHPoolVfs(opcoes: {
    name: string;
    directory: string;
    preserveOnInitFailure: boolean;
  }): Promise<PoolSqlite>;
}

interface ContextoWorker {
  location: Location;
  navigator: Navigator;
  onmessage: ((evento: MessageEvent<RequisicaoSqlite>) => void) | null;
  postMessage(resposta: RespostaSqlite, transferiveis?: Transferable[]): void;
}

const contexto = self as unknown as ContextoWorker;
const NOME_BANCO = '/csharp-cash.db';
let banco: BancoSqlite | undefined;
let pool: PoolSqlite | undefined;
let liberarLock: (() => void) | undefined;
let conclusaoLock: Promise<void> | undefined;
let fila = Promise.resolve();

async function inicializar(urlModulo: string): Promise<boolean> {
  if (banco) return true;
  if (!contexto.navigator.locks || !contexto.navigator.storage?.getDirectory) {
    throw new Error('Este navegador não oferece os recursos necessários para o banco local.');
  }

  const adquirido = await new Promise<boolean>((resolver, rejeitar) => {
    const solicitacaoLock = contexto.navigator.locks.request(
      'csharp-cash-sqlite',
      { ifAvailable: true },
      async (lock) => {
        if (!lock) {
          resolver(false);
          return;
        }

        const manterLock = new Promise<void>((liberar) => {
          liberarLock = liberar;
        });

        try {
          const url = new URL(urlModulo, contexto.location.href);
          if (url.origin !== contexto.location.origin) {
            throw new Error('O módulo SQLite deve pertencer à mesma origem da aplicação.');
          }
          const modulo = (await import(/* webpackIgnore: true */ url.href)) as {
            default: () => Promise<ModuloSqlite>;
          };
          const sqlite = await modulo.default();
          pool = await sqlite.installOpfsSAHPoolVfs({
            name: 'cash-sqlite',
            directory: '.cash-sqlite',
            preserveOnInitFailure: true,
          });
          await pool.reserveMinimumCapacity(8);
          pool.unlink('/restauracao-temporaria.db');
          pool.unlink('/schema-referencia.db');
          banco = new pool.OpfsSAHPoolDb(NOME_BANCO);
          const identificador = banco.selectValue('PRAGMA application_id');
          const versao = banco.selectValue('PRAGMA user_version');
          let versaoProtegida: number | undefined;
          if (typeof versao === 'number' && precisaBackupAntesDeMigrar(identificador, versao)) {
            await criarCopiaDeSeguranca(
              await contexto.navigator.storage.getDirectory(),
              exportarBackup(banco),
            );
            versaoProtegida = versao;
          }
          aplicarMigrations(banco, versaoProtegida);
          validarLimitesFinanceiros(banco);
          resolver(true);
          await manterLock;
        } catch (erro) {
          rejeitar(erro);
        } finally {
          try {
            banco?.close();
            pool?.pauseVfs();
          } finally {
            banco = undefined;
            pool = undefined;
            liberarLock = undefined;
          }
        }
      },
    );
    // A promessa da Web Locks API termina somente após a liberação do lock.
    const conclusao = solicitacaoLock.then(() => undefined);
    conclusaoLock = conclusao;
    void conclusao.catch(rejeitar);
  });

  return adquirido;
}

/** Exporta o banco íntegro entre operações da fila, sem transação de escrita ativa. */
function exportarBackup(conexao: BancoSqlite): ArrayBuffer {
  if (!pool) throw new Error('O armazenamento do banco não está disponível.');

  if (conexao.selectValue('PRAGMA journal_mode') !== 'delete') {
    throw new Error('O modo de journal do banco não permite esta exportação.');
  }

  if (
    conexao.selectValue('PRAGMA integrity_check') !== 'ok' ||
    conexao.selectObjects('PRAGMA foreign_key_check', []).length !== 0
  ) {
    throw new Error('O banco apresenta inconsistências. O backup não foi gerado.');
  }

  const bytes = pool.exportFile(NOME_BANCO);
  if (bytes.byteLength < 100) {
    throw new Error('O arquivo de backup está incompleto.');
  }

  const arquivo = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(arquivo).set(bytes);
  return arquivo;
}

/** Mantém validação, cópia de segurança e transação na mesma fila exclusiva. */
async function restaurarBanco(conexao: BancoSqlite, arquivo: ArrayBuffer): Promise<string> {
  if (!pool) throw new Error('O armazenamento do banco não está disponível.');
  validarArquivoSqlite(arquivo);

  const nomeTemporario = '/restauracao-temporaria.db';
  let temporario: BancoSqlite | undefined;
  let comandos: ComandoSql[];
  try {
    pool.importDb(nomeTemporario, arquivo);
    temporario = new pool.OpfsSAHPoolDb(nomeTemporario);
    validarBancoRestauracao(temporario, conexao, () => {
      if (!pool) throw new Error('Armazenamento indisponível.');
      return new pool.OpfsSAHPoolDb('/schema-referencia.db');
    });
    comandos = prepararRestauracao(temporario);
  } finally {
    temporario?.close();
    pool.unlink(nomeTemporario);
    pool.unlink('/schema-referencia.db');
  }

  const seguranca = await criarCopiaDeSeguranca(
    await contexto.navigator.storage.getDirectory(),
    exportarBackup(conexao),
  );
  restaurarRegistros(comandos, conexao);
  return seguranca;
}

async function processar(requisicao: RequisicaoSqlite): Promise<RespostaSqlite> {
  const { id } = requisicao;

  try {
    if (requisicao.tipo === 'inicializar') {
      if (!(await inicializar(requisicao.urlModulo))) {
        return {
          id,
          sucesso: false,
          codigo: 'ocupado',
          mensagem: 'O C#ASH está aberto em outra aba. Feche-a e tente novamente.',
        };
      }
    } else if (requisicao.tipo === 'encerrar') {
      liberarLock?.();
      await conclusaoLock;
    } else {
      const conexao = banco;
      if (!conexao) throw new Error('O banco de dados ainda não foi inicializado.');

      if (requisicao.tipo === 'exportarBackup') {
        return { id, sucesso: true, linhas: [], arquivo: exportarBackup(conexao) };
      }

      if (requisicao.tipo === 'criarBackupSeguranca') {
        const copiaSeguranca = await criarCopiaDeSeguranca(
          await contexto.navigator.storage.getDirectory(),
          exportarBackup(conexao),
        );
        return { id, sucesso: true, linhas: [], copiaSeguranca };
      }

      if (requisicao.tipo === 'restaurar') {
        const copiaSeguranca = await restaurarBanco(conexao, requisicao.arquivo);
        return { id, sucesso: true, linhas: [], copiaSeguranca };
      }

      if (requisicao.tipo === 'consultar') {
        const { sql, parametros } = requisicao.comando;
        return { id, sucesso: true, linhas: conexao.selectObjects(sql, parametros) };
      }

      conexao.transaction(() => {
        for (const { sql, parametros } of requisicao.comandos) {
          conexao.exec({ sql, bind: parametros });
        }
        validarLimitesFinanceiros(conexao);
      });
    }

    return { id, sucesso: true, linhas: [] };
  } catch (erro) {
    return {
      id,
      sucesso: false,
      codigo: 'falha',
      mensagem: erro instanceof Error ? erro.message : 'Não foi possível acessar o banco de dados.',
    };
  }
}

contexto.onmessage = ({ data }) => {
  fila = fila.then(async () => {
    const resposta = await processar(data);
    const transferiveis = resposta.sucesso && resposta.arquivo ? [resposta.arquivo] : [];
    contexto.postMessage(resposta, transferiveis);
  });
};
