import type { DestinoDeBackup } from './gravacao-externa';

/** Referência nativa a um arquivo escolhido pelo usuário. */
export type DestinoAutorizado = FileSystemFileHandle &
  DestinoDeBackup & {
    requestPermission(descritor: { mode: 'readwrite' }): Promise<PermissionState>;
  };

interface OpcoesDeSelecao {
  suggestedName: string;
  excludeAcceptAllOption: boolean;
  types: { description: string; accept: Record<string, string[]> }[];
}

export type SeletorDeBackup = (opcoes: OpcoesDeSelecao) => Promise<DestinoAutorizado>;

export type ResultadoSelecao =
  | { estado: 'selecionado'; destino: DestinoAutorizado }
  | { estado: 'cancelado' | 'indisponivel' };

/** Deve ser chamado diretamente a partir de uma ação do usuário. */
export async function selecionarDestinoBackup(
  seletor?: SeletorDeBackup,
): Promise<ResultadoSelecao> {
  if (!seletor) return { estado: 'indisponivel' };

  try {
    const destino = await seletor({
      suggestedName: 'csharp-cash-backup.db',
      excludeAcceptAllOption: true,
      types: [{ description: 'Banco SQLite', accept: { 'application/octet-stream': ['.db'] } }],
    });
    if (!destino.name.toLowerCase().endsWith('.db')) {
      throw new Error('Escolha um arquivo com a extensão .db.');
    }
    return { estado: 'selecionado', destino };
  } catch (erro) {
    if (erro instanceof DOMException && erro.name === 'AbortError') {
      return { estado: 'cancelado' };
    }
    throw erro;
  }
}
