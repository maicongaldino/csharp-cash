export type ValorSql = string | number | null;

export interface ComandoSql {
  sql: string;
  parametros: ValorSql[];
}

export type RequisicaoSqlite =
  | { id: number; tipo: 'inicializar'; urlModulo: string }
  | { id: number; tipo: 'consultar'; comando: ComandoSql }
  | { id: number; tipo: 'executar'; comandos: ComandoSql[] }
  | { id: number; tipo: 'exportarBackup' }
  | { id: number; tipo: 'criarBackupSeguranca' }
  | { id: number; tipo: 'restaurar'; arquivo: ArrayBuffer }
  | { id: number; tipo: 'recuperar'; urlModulo: string; arquivo: ArrayBuffer }
  | { id: number; tipo: 'encerrar' };

export type LinhaSql = Record<string, ValorSql>;

export type RespostaSqlite =
  | {
      id: number;
      sucesso: true;
      linhas: LinhaSql[];
      arquivo?: ArrayBuffer;
      copiaSeguranca?: string;
    }
  | { id: number; sucesso: false; codigo: 'ocupado' | 'falha' | 'corrompido'; mensagem: string };
