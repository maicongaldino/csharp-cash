import { DIRETORIO_BACKUPS_SEGURANCA } from '../persistence/sqlite/backup-seguranca';

import type { AcessoCopias, CopiaSeguranca } from '../../shared/models/copias-seguranca';
import { criptografarBackup, importarSenhaBackup } from './criptografia-backup';

/** Funciona independentemente da inicialização do SQLite. Não modifica os arquivos. */
async function listarCopiasSeguranca(): Promise<CopiaSeguranca[]> {
  const raiz = await navigator.storage.getDirectory();
  let diretorio: FileSystemDirectoryHandle;
  try {
    diretorio = await raiz.getDirectoryHandle(DIRETORIO_BACKUPS_SEGURANCA);
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'NotFoundError') return [];
    throw erro;
  }

  const copias: CopiaSeguranca[] = [];
  for await (const entrada of diretorio.values()) {
    if (entrada.kind !== 'file' || !entrada.name.startsWith('seguranca-')) continue;
    const arquivo = await (await diretorio.getFileHandle(entrada.name)).getFile();
    if (arquivo.size < 100 || !arquivo.name.endsWith('.db')) continue;
    copias.push({ nome: arquivo.name, tamanhoBytes: arquivo.size, data: arquivo.lastModified });
  }
  return copias.sort((a, b) => b.data - a.data);
}

async function obterCopiaSeguranca(nome: string): Promise<File> {
  if (!nome.startsWith('seguranca-') || !nome.endsWith('.db') || nome.includes('/')) {
    throw new Error('Nome de cópia de segurança inválido.');
  }
  const raiz = await navigator.storage.getDirectory();
  const diretorio = await raiz.getDirectoryHandle(DIRETORIO_BACKUPS_SEGURANCA);
  return (await diretorio.getFileHandle(nome)).getFile();
}

export const acessoCopias: AcessoCopias = {
  listar: listarCopiasSeguranca,
  async exportar(nome, senha) {
    const chave = await importarSenhaBackup(senha);
    const arquivo = await obterCopiaSeguranca(nome);
    const snapshot = await arquivo.arrayBuffer();
    try {
      return new Blob([await criptografarBackup(snapshot, chave)]);
    } finally {
      new Uint8Array(snapshot).fill(0);
    }
  },
};
