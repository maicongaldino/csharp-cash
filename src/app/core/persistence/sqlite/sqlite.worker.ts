import { aplicarMigrations, precisaBackupAntesDeMigrar } from './migrations/migrations';
import { validarLimitesFinanceiros } from './limites-financeiros';
import { solicitarLockExclusivo } from './sqlite-lock';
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
  getFileNames(): string[];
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
const ARQUIVO_BANCO_ATIVO = 'csharp-cash-banco-ativo';
const NOME_RECUPERADO = /^\/csharp-cash-recuperado-[a-f0-9-]{36}\.db$/;
let nomeBanco = NOME_BANCO;
let banco: BancoSqlite | undefined;
let pool: PoolSqlite | undefined;
let liberarLock: (() => void) | undefined;
let conclusaoLock: Promise<void> | undefined;
let fila = Promise.resolve();

class BancoCorrompido extends Error {}

async function identificarBanco(raiz: FileSystemDirectoryHandle, vfs: PoolSqlite): Promise<string> {
  const nomes = vfs.getFileNames();
  const bancoPadrao = () => {
    if (!nomes.includes(NOME_BANCO) && nomes.some((nome) => NOME_RECUPERADO.test(nome))) {
      throw new Error('A referência ao banco recuperado está indisponível.');
    }
    return NOME_BANCO;
  };
  try {
    const marcador = await raiz.getFileHandle(ARQUIVO_BANCO_ATIVO);
    const arquivo = await marcador.getFile();
    if (arquivo.size === 0) return bancoPadrao();
    const nome = arquivo.size <= 100 ? await arquivo.text() : '';
    if (!NOME_RECUPERADO.test(nome) || !nomes.includes(nome)) {
      throw new Error('A referência ao banco recuperado está indisponível.');
    }
    return nome;
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'NotFoundError') return bancoPadrao();
    throw erro;
  }
}

function validarIntegridade(conexao: BancoSqlite): void {
  if (conexao.selectValue('PRAGMA quick_check(1)') !== 'ok') {
    throw new BancoCorrompido(
      'O banco local está corrompido. Restaure um backup para recuperar os dados.',
    );
  }
}

function erroDeCorrupcao(erro: unknown): boolean {
  if (erro instanceof BancoCorrompido) return true;
  if (!(erro instanceof Error) || !('resultCode' in erro) || typeof erro.resultCode !== 'number') {
    return false;
  }
  const codigoPrimario = erro.resultCode & 0xff;
  return codigoPrimario === 11 || codigoPrimario === 26; // SQLITE_CORRUPT, SQLITE_NOTADB
}

async function inicializar(urlModulo: string, recuperacao?: ArrayBuffer): Promise<boolean> {
  if (banco) {
    if (recuperacao) throw new Error('O banco está acessível. Restaure pelas configurações.');
    return true;
  }
  if (!contexto.navigator.locks || !contexto.navigator.storage?.getDirectory) {
    throw new Error('Este navegador não oferece os recursos necessários para o banco local.');
  }

  const adquirido = await new Promise<boolean>((resolver, rejeitar) => {
    const solicitacaoLock = solicitarLockExclusivo(
      contexto.navigator.locks,
      'csharp-cash-sqlite',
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
          pool.unlink('/restauracao-temporaria.db');
          pool.unlink('/schema-referencia.db');
          await pool.reserveMinimumCapacity(Math.max(8, pool.getFileNames().length + 4));
          const raiz = await contexto.navigator.storage.getDirectory();
          nomeBanco = await identificarBanco(raiz, pool);
          let recuperado = false;
          try {
            banco = new pool.OpfsSAHPoolDb(nomeBanco);
            validarIntegridade(banco);
          } catch (erro) {
            if (!erroDeCorrupcao(erro)) throw erro;
            if (!recuperacao) {
              throw new BancoCorrompido(
                'O banco local está corrompido. Restaure um backup para recuperar os dados.',
              );
            }
            banco?.close();
            banco = undefined;
            banco = await prepararBancoRecuperado(raiz, pool, recuperacao);
            recuperado = true;
          }
          if (recuperacao && !recuperado) {
            throw new Error('O banco está acessível. Restaure pelas configurações.');
          }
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

  const bytes = pool.exportFile(nomeBanco);
  if (bytes.byteLength < 100) {
    throw new Error('O arquivo de backup está incompleto.');
  }

  const arquivo = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(arquivo).set(bytes);
  return arquivo;
}

function prepararComandosDeRestauracao(
  vfs: PoolSqlite,
  conexao: BancoSqlite,
  arquivo: ArrayBuffer,
): ComandoSql[] {
  validarArquivoSqlite(arquivo);

  const nomeTemporario = '/restauracao-temporaria.db';
  let temporario: BancoSqlite | undefined;
  try {
    vfs.importDb(nomeTemporario, arquivo);
    temporario = new vfs.OpfsSAHPoolDb(nomeTemporario);
    validarBancoRestauracao(
      temporario,
      conexao,
      () => new vfs.OpfsSAHPoolDb('/schema-referencia.db'),
    );
    return prepararRestauracao(temporario);
  } finally {
    temporario?.close();
    vfs.unlink(nomeTemporario);
    vfs.unlink('/schema-referencia.db');
  }
}

/** Confirma o novo banco antes de trocar a referência. O arquivo anterior permanece no VFS. */
async function prepararBancoRecuperado(
  raiz: FileSystemDirectoryHandle,
  vfs: PoolSqlite,
  arquivo: ArrayBuffer,
): Promise<BancoSqlite> {
  validarArquivoSqlite(arquivo);
  const nome = `/csharp-cash-recuperado-${crypto.randomUUID()}.db`;
  const candidato = new vfs.OpfsSAHPoolDb(nome);
  let publicando = false;
  try {
    aplicarMigrations(candidato);
    restaurarRegistros(prepararComandosDeRestauracao(vfs, candidato, arquivo), candidato);
    validarIntegridade(candidato);
    const marcador = await raiz.getFileHandle(ARQUIVO_BANCO_ATIVO, { create: true });
    const escritor = await marcador.createWritable();
    try {
      await escritor.write(nome);
      publicando = true;
      await escritor.close();
    } catch (erro) {
      await escritor.abort().catch(() => undefined);
      throw erro;
    }
    nomeBanco = nome;
    return candidato;
  } catch (erro) {
    candidato.close();
    if (!publicando) vfs.unlink(nome);
    throw erro;
  }
}

/** Mantém validação, cópia de segurança e transação na mesma fila exclusiva. */
async function restaurarBanco(conexao: BancoSqlite, arquivo: ArrayBuffer): Promise<string> {
  if (!pool) throw new Error('O armazenamento do banco não está disponível.');
  const comandos = prepararComandosDeRestauracao(pool, conexao, arquivo);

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
    if (requisicao.tipo === 'inicializar' || requisicao.tipo === 'recuperar') {
      const recuperacao = requisicao.tipo === 'recuperar' ? requisicao.arquivo : undefined;
      if (!(await inicializar(requisicao.urlModulo, recuperacao))) {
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
      codigo: erro instanceof BancoCorrompido ? 'corrompido' : 'falha',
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
