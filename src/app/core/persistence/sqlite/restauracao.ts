import { IDENTIFICADOR_BANCO, VERSAO_BANCO } from './migrations/migrations';
import { validarLimitesFinanceiros } from './limites-financeiros';
import { paraReais } from '../../repositories/conversao-monetaria';
import type { ComandoSql, LinhaSql, ValorSql } from './sqlite-protocol.model';

export const LIMITE_ARQUIVO_RESTAURACAO = 32 * 1024 * 1024;

export interface BancoRestauravel {
  exec(comando: string | { sql: string; bind: ValorSql[] }): unknown;
  selectValue(sql: string): unknown;
  selectObjects(sql: string, parametros: ValorSql[]): LinhaSql[];
  transaction<T>(operacao: () => T): T;
  close(): void;
}

const TABELAS = [
  { nome: 'cartoes', colunas: ['id', 'nome', 'limite_centavos', 'cor'] },
  {
    nome: 'gastos_fixos',
    colunas: [
      'id',
      'descricao',
      'valor_centavos',
      'dia_vencimento',
      'categoria',
      'metodo_pagamento',
      'vigente_ate',
    ],
  },
  {
    nome: 'transacoes',
    colunas: [
      'id',
      'descricao',
      'valor_centavos',
      'data',
      'tipo',
      'categoria',
      'metodo_pagamento',
      'origem_fixo_id',
    ],
  },
  {
    nome: 'configuracoes',
    colunas: [
      'id',
      'renda_mensal_centavos',
      'meta_economia_porcentagem',
      'dinheiro_guardado_centavos',
      'objetivo_financeiro_centavos',
    ],
  },
] as const;

const CONSULTA_SCHEMA = 'SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name';

export function validarArquivoSqlite(arquivo: ArrayBuffer): void {
  if (arquivo.byteLength < 100 || arquivo.byteLength > LIMITE_ARQUIVO_RESTAURACAO) {
    throw new Error('Selecione um banco SQLite válido de até 32 MiB.');
  }
  const bytes = new Uint8Array(arquivo);
  if (new TextDecoder().decode(bytes.subarray(0, 16)) !== 'SQLite format 3\0') {
    throw new Error('O arquivo selecionado não é um banco SQLite.');
  }
  if (bytes[18] !== 1 || bytes[19] !== 1) {
    throw new Error('O arquivo precisa ser um snapshot SQLite sem WAL pendente.');
  }
}

/** Aceita somente o schema atual conhecido; não executa SQL do arquivo importado. */
export function validarBancoRestauracao(origem: BancoRestauravel, ativo: BancoRestauravel): void {
  origem.exec('PRAGMA trusted_schema = OFF');
  origem.exec('PRAGMA query_only = ON');
  origem.exec('PRAGMA foreign_keys = ON');

  if (origem.selectValue('PRAGMA application_id') !== IDENTIFICADOR_BANCO) {
    throw new Error('O banco selecionado não pertence ao C#ASH.');
  }
  if (origem.selectValue('PRAGMA user_version') !== VERSAO_BANCO) {
    throw new Error('A versão do banco selecionado não é compatível.');
  }

  const schema = (banco: BancoRestauravel) =>
    JSON.stringify(banco.selectObjects(CONSULTA_SCHEMA, []));
  if (schema(origem) !== schema(ativo)) {
    throw new Error('O schema do banco selecionado não é compatível.');
  }
  if (
    origem.selectValue('PRAGMA integrity_check') !== 'ok' ||
    origem.selectObjects('PRAGMA foreign_key_check', []).length !== 0
  ) {
    throw new Error('O banco selecionado apresenta inconsistências.');
  }
  if (
    origem.selectValue("SELECT COUNT(*) FROM configuracoes WHERE id = 'config'") !== 1 ||
    origem.selectValue('SELECT COUNT(*) FROM configuracoes') !== 1 ||
    origem.selectValue(
      'SELECT COUNT(*) FROM configuracoes WHERE meta_economia_porcentagem NOT BETWEEN 0 AND 100',
    ) !== 0
  ) {
    throw new Error('O banco contém configurações financeiras inválidas.');
  }
  validarLimitesFinanceiros(origem);
}

/** Lê apenas colunas conhecidas e prepara comandos parametrizados. */
export function prepararRestauracao(origem: BancoRestauravel): ComandoSql[] {
  const comandos: ComandoSql[] = [];
  for (const tabela of TABELAS) {
    const colunas = tabela.colunas.join(', ');
    const linhas = origem.selectObjects(`SELECT ${colunas} FROM ${tabela.nome} ORDER BY rowid`, []);
    comandos.push({ sql: `DELETE FROM ${tabela.nome}`, parametros: [] });
    const sql = `INSERT INTO ${tabela.nome} (${colunas}) VALUES (${tabela.colunas.map(() => '?').join(', ')})`;
    for (const linha of linhas) {
      const parametros = tabela.colunas.map((coluna) => {
        const valor = linha[coluna];
        if (valor === undefined || (typeof valor === 'number' && !Number.isFinite(valor))) {
          throw new Error('O banco contém valores inválidos.');
        }
        if (coluna.endsWith('_centavos') && valor !== null) {
          if (typeof valor !== 'number') throw new Error('Valor monetário inválido.');
          paraReais(valor);
        }
        return valor;
      });
      comandos.push({ sql, parametros });
    }
  }
  return comandos;
}

/** Substitui registros em uma única transação; qualquer falha provoca rollback. */
export function restaurarRegistros(comandos: ComandoSql[], ativo: BancoRestauravel): void {
  ativo.transaction(() => {
    for (const comando of comandos) {
      ativo.exec({ sql: comando.sql, bind: comando.parametros });
    }
    validarLimitesFinanceiros(ativo);
    if (
      ativo.selectValue('PRAGMA integrity_check') !== 'ok' ||
      ativo.selectObjects('PRAGMA foreign_key_check', []).length !== 0
    ) {
      throw new Error('Não foi possível confirmar a integridade da restauração.');
    }
  });
}
