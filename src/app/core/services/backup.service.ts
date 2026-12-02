import { Injectable, inject } from '@angular/core';
import { SqliteService } from '../persistence/sqlite/sqlite.service';

export interface ArquivoDeBackup {
  nome: string;
  tamanhoBytes: number;
  dataIso: string;
  blob: Blob;
}

@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly sqlite = inject(SqliteService);

  /** Prepara uma cópia íntegra do banco para download ou gravação externa. */
  async preparar(): Promise<ArquivoDeBackup> {
    const arquivo = await this.sqlite.exportarBackup();
    const dataIso = new Date().toISOString();
    const nome = `csharp-cash-${dataIso.replace(/[:.]/g, '-')}.db`;
    const blob = new Blob([arquivo], { type: 'application/octet-stream' });
    return { nome, tamanhoBytes: arquivo.byteLength, dataIso, blob };
  }
}
