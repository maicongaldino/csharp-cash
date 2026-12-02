import { Injectable, inject } from '@angular/core';
import { SqliteService } from '../persistence/sqlite/sqlite.service';
import { obterDestino, removerDestino, salvarDestino } from '../backup/armazenamento-destino';
import {
  selecionarDestinoBackup,
  type DestinoAutorizado,
  type ResultadoSelecao,
  type SeletorDeBackup,
} from '../backup/destino-de-backup';
import { gravarBackupExterno, type ResultadoGravacao } from '../backup/gravacao-externa';

export interface ArquivoDeBackup {
  nome: string;
  tamanhoBytes: number;
  dataIso: string;
  blob: Blob;
}

@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly sqlite = inject(SqliteService);

  readonly destinoDisponivel =
    typeof (window as Window & { showSaveFilePicker?: SeletorDeBackup }).showSaveFilePicker ===
    'function';

  obterDestino(): Promise<DestinoAutorizado | null> {
    return obterDestino();
  }

  /** Abre o seletor antes de qualquer await que possa consumir a ativação. */
  async selecionarDestino(): Promise<ResultadoSelecao> {
    const navegador = window as Window & { showSaveFilePicker?: SeletorDeBackup };
    const resultado = await selecionarDestinoBackup(navegador.showSaveFilePicker?.bind(navegador));
    if (resultado.estado === 'selecionado') await salvarDestino(resultado.destino);
    return resultado;
  }

  desvincularDestino(): Promise<void> {
    return removerDestino();
  }

  /** A solicitação de permissão exige uma ação explícita do usuário. */
  solicitarPermissao(destino: DestinoAutorizado): Promise<PermissionState> {
    return destino.requestPermission({ mode: 'readwrite' });
  }

  gravarNoDestino(destino: DestinoAutorizado | null): Promise<ResultadoGravacao> {
    return gravarBackupExterno(destino, () => this.preparar());
  }

  /** Prepara uma cópia íntegra do banco para download ou gravação externa. */
  async preparar(): Promise<ArquivoDeBackup> {
    const arquivo = await this.sqlite.exportarBackup();
    const dataIso = new Date().toISOString();
    const nome = `csharp-cash-${dataIso.replace(/[:.]/g, '-')}.db`;
    const blob = new Blob([arquivo], { type: 'application/octet-stream' });
    return { nome, tamanhoBytes: arquivo.byteLength, dataIso, blob };
  }
}
