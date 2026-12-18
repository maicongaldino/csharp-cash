import { gravarArquivoVerificado } from '../../backup/gravacao-externa';

export const DIRETORIO_BACKUPS_SEGURANCA = 'csharp-cash-backups-seguranca';

/**
 * Guarda uma cópia independente do VFS e verifica os bytes gravados.
 * Não substitui backup externo: a limpeza dos dados da origem também remove esta cópia.
 */
export async function criarCopiaDeSeguranca(
  raiz: FileSystemDirectoryHandle,
  arquivo: ArrayBuffer,
): Promise<string> {
  const nome = `seguranca-${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomUUID()}.db`;
  const diretorio = await raiz.getDirectoryHandle(DIRETORIO_BACKUPS_SEGURANCA, { create: true });
  const destino = await diretorio.getFileHandle(nome, { create: true });
  const blob = new Blob([arquivo], { type: 'application/octet-stream' });

  try {
    await gravarArquivoVerificado(destino, blob);
    return nome;
  } catch (erro) {
    // Remove exclusivamente o arquivo novo e não confirmado desta tentativa.
    await diretorio.removeEntry(nome).catch(() => undefined);
    throw erro;
  }
}
