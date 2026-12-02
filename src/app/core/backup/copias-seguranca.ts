import { DIRETORIO_BACKUPS_SEGURANCA } from '../persistence/sqlite/backup-seguranca';

interface DiretorioEnumeravel extends FileSystemDirectoryHandle {
  values(): AsyncIterableIterator<FileSystemHandle>;
}

export interface CopiaSeguranca {
  nome: string;
  tamanhoBytes: number;
  data: number;
}

/** Funciona independentemente da inicialização do SQLite. Não modifica os arquivos. */
export async function listarCopiasSeguranca(): Promise<CopiaSeguranca[]> {
  const raiz = await navigator.storage.getDirectory();
  let diretorio: FileSystemDirectoryHandle;
  try {
    diretorio = await raiz.getDirectoryHandle(DIRETORIO_BACKUPS_SEGURANCA);
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'NotFoundError') return [];
    throw erro;
  }

  const copias: CopiaSeguranca[] = [];
  for await (const entrada of (diretorio as DiretorioEnumeravel).values()) {
    if (entrada.kind !== 'file' || !entrada.name.startsWith('seguranca-')) continue;
    const arquivo = await (await diretorio.getFileHandle(entrada.name)).getFile();
    if (arquivo.size < 100 || !arquivo.name.endsWith('.db')) continue;
    copias.push({ nome: arquivo.name, tamanhoBytes: arquivo.size, data: arquivo.lastModified });
  }
  return copias.sort((a, b) => b.data - a.data);
}

export async function obterCopiaSeguranca(nome: string): Promise<File> {
  if (!nome.startsWith('seguranca-') || !nome.endsWith('.db') || nome.includes('/')) {
    throw new Error('Nome de cópia de segurança inválido.');
  }
  const raiz = await navigator.storage.getDirectory();
  const diretorio = await raiz.getDirectoryHandle(DIRETORIO_BACKUPS_SEGURANCA);
  return (await diretorio.getFileHandle(nome)).getFile();
}
