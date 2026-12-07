import { criptografarBackup, hashBackup, LIMITE_BACKUP_CRIPTOGRAFADO } from './criptografia-backup';
import { gravarArquivoVerificado, type DestinoDeBackup } from './gravacao-externa';

export const LIMITE_COPIAS_AUTOMATICAS = 5;
const NOME_COPIA =
  /^csharp-cash-auto-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.cashbackup$/;
const HASH = /^[a-f0-9]{64}$/;

export interface CopiaAutomatica {
  nome: string;
  dataIso: string;
  hashArquivo: string;
  hashSnapshot: string;
}

export interface PastaBackup {
  readonly name: string;
  queryPermission(descritor: { mode: 'readwrite' }): Promise<PermissionState>;
  getFileHandle(
    nome: string,
    opcoes?: { create?: boolean },
  ): Promise<Pick<DestinoDeBackup, 'getFile' | 'createWritable'>>;
  removeEntry(nome: string): Promise<void>;
}

export type ResultadoRotacao =
  | { estado: 'sem_permissao' }
  | { estado: 'sem_alteracao'; aviso: string }
  | { estado: 'gravado'; copia: CopiaAutomatica; aviso: string };

export function copiaAutomaticaValida(valor: unknown): valor is CopiaAutomatica {
  if (typeof valor !== 'object' || valor === null) return false;
  const copia = valor as Partial<CopiaAutomatica>;
  return (
    typeof copia.nome === 'string' &&
    NOME_COPIA.test(copia.nome) &&
    typeof copia.dataIso === 'string' &&
    Number.isFinite(Date.parse(copia.dataIso)) &&
    typeof copia.hashArquivo === 'string' &&
    HASH.test(copia.hashArquivo) &&
    typeof copia.hashSnapshot === 'string' &&
    HASH.test(copia.hashSnapshot)
  );
}

async function conferir(pasta: PastaBackup, copia: CopiaAutomatica): Promise<boolean> {
  try {
    const arquivo = await (await pasta.getFileHandle(copia.nome)).getFile();
    return (
      arquivo.size <= LIMITE_BACKUP_CRIPTOGRAFADO &&
      (await hashBackup(await arquivo.arrayBuffer())) === copia.hashArquivo
    );
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'NotFoundError') return false;
    throw erro;
  }
}

/** Nunca exclui arquivo externo sem registro confirmado e conteúdo idêntico ao originalmente gravado. */
async function aparar(
  pasta: PastaBackup,
  copias: CopiaAutomatica[],
  persistir: (copias: CopiaAutomatica[]) => Promise<void>,
): Promise<string> {
  const mantidas = copias.slice(0, LIMITE_COPIAS_AUTOMATICAS);
  const antigas = copias.slice(LIMITE_COPIAS_AUTOMATICAS);
  if (!antigas.length) return '';
  // Se alguma das cinco mais novas não estiver íntegra, preservar todas as antigas.
  for (const copia of mantidas) {
    if (!(await conferir(pasta, copia))) {
      return 'Uma das cinco cópias recentes foi removida ou alterada. As antigas foram preservadas.';
    }
  }
  let aviso = '';
  for (const copia of antigas) {
    try {
      if ((await pasta.queryPermission({ mode: 'readwrite' })) !== 'granted') {
        throw new Error('Permissão revogada.');
      }
      if (await conferir(pasta, copia)) {
        await pasta.removeEntry(copia.nome);
      } else {
        aviso =
          'Uma cópia antiga não foi encontrada ou foi alterada. Nenhum arquivo desconhecido foi apagado.';
      }
    } catch {
      mantidas.push(copia);
      aviso = 'Backup confirmado, mas não foi possível limpar todas as cópias antigas.';
    }
  }
  if (antigas.length) await persistir(mantidas);
  return aviso;
}

/** Escreve em nome novo, confere, registra e só então permite a rotação de arquivos antigos. */
export async function gravarCopiaAutomatica(
  pasta: PastaBackup,
  snapshot: ArrayBuffer,
  chave: CryptoKey,
  registros: readonly CopiaAutomatica[],
  persistir: (copias: CopiaAutomatica[]) => Promise<void>,
): Promise<ResultadoRotacao> {
  if ((await pasta.queryPermission({ mode: 'readwrite' })) !== 'granted') {
    return { estado: 'sem_permissao' };
  }
  const copias = [...registros]
    .filter(copiaAutomaticaValida)
    .filter((copia, i, lista) => lista.findIndex((item) => item.nome === copia.nome) === i);
  const hashSnapshot = await hashBackup(snapshot);
  if (copias[0]?.hashSnapshot === hashSnapshot && (await conferir(pasta, copias[0]))) {
    const aviso = await aparar(pasta, copias, persistir);
    return { estado: 'sem_alteracao', aviso };
  }
  const cifrado = await criptografarBackup(snapshot, chave);
  const hashArquivo = await hashBackup(cifrado);
  if ((await pasta.queryPermission({ mode: 'readwrite' })) !== 'granted') {
    return { estado: 'sem_permissao' };
  }
  const dataIso = new Date().toISOString();
  const nome = `csharp-cash-auto-${dataIso.replace(/[:.]/g, '-')}-${crypto.randomUUID()}.cashbackup`;
  // O nome exclusivo evita sobrescrever backups ou arquivos já existentes.
  try {
    await pasta.getFileHandle(nome);
    throw new Error('Já existe um arquivo com o nome gerado.');
  } catch (erro) {
    if (!(erro instanceof DOMException) || erro.name !== 'NotFoundError') throw erro;
  }
  const destino = await pasta.getFileHandle(nome, { create: true });
  try {
    await gravarArquivoVerificado(destino, new Blob([cifrado]));
  } catch (erro) {
    // Limpeza limitada ao arquivo recém-criado; nunca tocar nas cinco cópias anteriores.
    await pasta.removeEntry(nome).catch(() => undefined);
    throw erro;
  }
  const copia = { nome, dataIso, hashArquivo, hashSnapshot };
  const atualizadas = [copia, ...copias];
  // Se a persistência falhar, nenhuma cópia anterior é removida.
  await persistir(atualizadas);
  const aviso = await aparar(pasta, atualizadas, persistir);
  return { estado: 'gravado', copia, aviso };
}
