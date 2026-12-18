import { MIGRATION_0001 } from './migration-0001';
import { MIGRATION_0002, validarRegistrosFinanceiros } from './migration-0002';
import { MIGRATION_0003 } from './migration-0003';
import { MIGRATION_0004 } from './migration-0004';
import { MIGRATION_0005 } from './migration-0005';
import { MIGRATION_0006 } from './migration-0006';
import { validarLimitesFinanceiros } from '../limites-financeiros';

export const IDENTIFICADOR_BANCO = 0x43415348;

interface BancoSqlite {
  exec(sql: string): unknown;
  selectValue(sql: string): unknown;
  transaction<T>(operacao: () => T): T;
}

const MIGRATIONS = [
  MIGRATION_0001,
  MIGRATION_0002,
  MIGRATION_0003,
  MIGRATION_0004,
  MIGRATION_0005,
  MIGRATION_0006,
] as const;
export const VERSAO_BANCO = MIGRATIONS.length;

/** Bancos existentes exigem cópia de segurança antes de avançar de versão. */
export function precisaBackupAntesDeMigrar(identificador: unknown, versao: unknown): boolean {
  return (
    identificador === IDENTIFICADOR_BANCO &&
    typeof versao === 'number' &&
    Number.isInteger(versao) &&
    versao > 0 &&
    versao < VERSAO_BANCO
  );
}

/** Aplica migrations em transação e rejeita bancos desconhecidos ou mais recentes. */
export function aplicarMigrations(
  banco: BancoSqlite,
  versaoProtegida?: number,
  versaoDestino: number = VERSAO_BANCO,
): void {
  if (!Number.isInteger(versaoDestino) || versaoDestino < 1 || versaoDestino > VERSAO_BANCO) {
    throw new Error('Versão de destino inválida.');
  }
  banco.exec('PRAGMA foreign_keys = ON');
  banco.transaction(() => {
    const identificador = banco.selectValue('PRAGMA application_id');
    const versao = banco.selectValue('PRAGMA user_version');

    if (typeof versao !== 'number' || !Number.isInteger(versao) || versao < 0) {
      throw new Error('Versão do banco inválida.');
    }

    if (identificador !== IDENTIFICADOR_BANCO) {
      const tabelas = banco.selectValue(
        "SELECT COUNT(*) FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%'",
      );
      if (identificador !== 0 || versao !== 0 || tabelas !== 0) {
        throw new Error('O banco de dados não pertence ao C#ASH.');
      }
    }

    if (versao > versaoDestino) {
      throw new Error('O banco foi criado por uma versão mais recente do C#ASH.');
    }

    if (precisaBackupAntesDeMigrar(identificador, versao) && versaoProtegida !== versao) {
      throw new Error('É necessário gerar uma cópia de segurança antes de atualizar o banco.');
    }

    for (let indice = versao; indice < versaoDestino; indice++) {
      if (indice === 1) {
        validarRegistrosFinanceiros(banco);
        validarLimitesFinanceiros(banco);
      }
      banco.exec(MIGRATIONS[indice]);
      banco.exec(`PRAGMA user_version = ${indice + 1}`);
    }

    if (identificador !== IDENTIFICADOR_BANCO) {
      banco.exec(`PRAGMA application_id = ${IDENTIFICADOR_BANCO}`);
    }
  });
}
