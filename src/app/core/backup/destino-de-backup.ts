import type { PastaBackup } from './rotacao-backup';

export type PastaAutorizada = FileSystemDirectoryHandle &
  PastaBackup & {
    requestPermission(descritor: { mode: 'readwrite' }): Promise<PermissionState>;
  };

export type SeletorDeBackup = (opcoes: { mode: 'readwrite' }) => Promise<PastaAutorizada>;

export type ResultadoSelecao =
  | { estado: 'selecionado'; destino: PastaAutorizada }
  | { estado: 'cancelado' | 'indisponivel' };

export function pastaAutorizada(valor: unknown): valor is PastaAutorizada {
  return (
    typeof FileSystemDirectoryHandle !== 'undefined' &&
    valor instanceof FileSystemDirectoryHandle &&
    'queryPermission' in valor &&
    typeof valor.queryPermission === 'function' &&
    'requestPermission' in valor &&
    typeof valor.requestPermission === 'function'
  );
}

/** A seleção deve ser chamada diretamente a partir de uma ação do usuário. */
export async function selecionarDestinoBackup(
  seletor?: SeletorDeBackup,
): Promise<ResultadoSelecao> {
  if (!seletor) return { estado: 'indisponivel' };
  try {
    const destino = await seletor({ mode: 'readwrite' });
    if (!pastaAutorizada(destino)) throw new Error('Pasta não compatível com o navegador.');
    return { estado: 'selecionado', destino };
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'AbortError') {
      return { estado: 'cancelado' };
    }
    throw erro;
  }
}
