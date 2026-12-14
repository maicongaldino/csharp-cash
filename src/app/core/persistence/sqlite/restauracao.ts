import { aplicarMigrations, IDENTIFICADOR_BANCO, VERSAO_BANCO } from './migrations/migrations';
import { validarRegistrosFinanceiros } from './migrations/migration-0002';
import { validarLimitesFinanceiros } from './limites-financeiros';
import { paraReais } from '../../../shared/utils/monetario.util';
import type { ComandoSql, LinhaSql, ValorSql } from './sqlite-protocol.model';

export const LIMITE_ARQUIVO_RESTAURACAO = 32 * 1024 * 1024;

interface BancoRestauravel {
  exec(comando: string | { sql: string; bind: ValorSql[] }): unknown;
  selectValue(sql: string): unknown;
  selectObjects(sql: string, parametros: ValorSql[]): LinhaSql[];
  transaction<T>(operacao: () => T): T;
  close(): void;
}

const TABELAS = [
  { nome: 'cartoes', colunas: ['id', 'nome', 'limite_centavos', 'cor', 'arquivado'] },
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
      'vigente_desde',
    ],
  },
  {
    nome: 'gastos_fixos_historico',
    colunas: [
      'fixo_id',
      'descricao',
      'valor_centavos',
      'dia_vencimento',
      'categoria',
      'metodo_pagamento',
      'vigente_ate',
      'vigente_desde',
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
      'competencia_fixo',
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
      'nome_objetivo_financeiro',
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

/** Valida o schema conhecido de cada versão antes de migrar a cópia temporária. */
export function validarBancoRestauracao(
  origem: BancoRestauravel,
  ativo: BancoRestauravel,
  criarReferencia?: () => BancoRestauravel,
): void {
  origem.exec('PRAGMA trusted_schema = OFF');
  origem.exec('PRAGMA query_only = ON');
  origem.exec('PRAGMA foreign_keys = ON');

  if (origem.selectValue('PRAGMA application_id') !== IDENTIFICADOR_BANCO) {
    throw new Error('O banco selecionado não pertence ao C#ASH.');
  }
  const versao = origem.selectValue('PRAGMA user_version');
  if (
    typeof versao !== 'number' ||
    !Number.isInteger(versao) ||
    versao < 1 ||
    versao > VERSAO_BANCO
  ) {
    throw new Error('A versão do banco selecionado não é compatível.');
  }

  const schema = (banco: BancoRestauravel) =>
    JSON.stringify(banco.selectObjects(CONSULTA_SCHEMA, []));
  let esperado = schema(ativo);
  if (versao < VERSAO_BANCO) {
    if (!criarReferencia) throw new Error('Não foi possível validar o schema da versão anterior.');
    const referencia = criarReferencia();
    try {
      aplicarMigrations(referencia, undefined, versao);
      esperado = schema(referencia);
    } finally {
      referencia.close();
    }
  }
  if (schema(origem) !== esperado) {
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
  validarRegistrosFinanceiros(origem, versao >= 4);
  if (versao < VERSAO_BANCO) {
    // O arquivo original permanece intocado. Apenas a cópia descartável é gravável.
    origem.exec('PRAGMA query_only = OFF');
    try {
      aplicarMigrations(origem, versao);
    } finally {
      origem.exec('PRAGMA query_only = ON');
    }
    if (schema(origem) !== schema(ativo) || origem.selectValue('PRAGMA integrity_check') !== 'ok') {
      throw new Error('Não foi possível confirmar o schema migrado do backup.');
    }
  }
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
    validarRegistrosFinanceiros(ativo, true);
    if (
      ativo.selectValue('PRAGMA integrity_check') !== 'ok' ||
      ativo.selectObjects('PRAGMA foreign_key_check', []).length !== 0
    ) {
      throw new Error('Não foi possível confirmar a integridade da restauração.');
    }
  });
}
