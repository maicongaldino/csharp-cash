import { Injectable, inject } from '@angular/core';
import { SqliteService } from '../persistence/sqlite/sqlite.service';

export interface DownloadDeBackup {
  nome: string;
  tamanhoBytes: number;
  dataIso: string;
  estado: 'download_solicitado';
}

@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly sqlite = inject(SqliteService);

  /** Solicita o download; o navegador não confirma a gravação no destino. */
  async baixar(): Promise<DownloadDeBackup> {
    const arquivo = await this.sqlite.exportarBackup();
    const dataIso = new Date().toISOString();
    const nome = `csharp-cash-${dataIso.replace(/[:.]/g, '-')}.db`;
    const url = URL.createObjectURL(new Blob([arquivo], { type: 'application/vnd.sqlite3' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = nome;

    try {
      document.body.appendChild(link);
      link.click();
      return { nome, tamanhoBytes: arquivo.byteLength, dataIso, estado: 'download_solicitado' };
    } finally {
      link.remove();
      // O navegador precisa consumir a URL antes de ela ser revogada.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
  }
}
