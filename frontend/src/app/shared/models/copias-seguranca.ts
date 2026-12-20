import { InjectionToken } from '@angular/core';

export interface CopiaSeguranca {
  nome: string;
  tamanhoBytes: number;
  data: number;
}

export interface AcessoCopias {
  listar(): Promise<CopiaSeguranca[]>;
  exportar(nome: string, senha: string): Promise<Blob>;
}
export const COPIAS_SEGURANCA = new InjectionToken<AcessoCopias>('Cópias de segurança');
