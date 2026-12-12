// Congelar os limites desta versão: uma migration publicada não depende de regras futuras.
const LIMITE_CENTAVOS = 4_503_599_627_370_495;
const LIMITE_TEXTO_FINANCEIRO = 500;

// Mesma lista de espaços removidos por String.trim(), incluindo Unicode.
const ESPACOS =
  'char(9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279)';
const texto = (coluna: string, minimo = 1) =>
  `instr(${coluna}, char(0)) = 0 AND length(trim(${coluna}, ${ESPACOS})) BETWEEN ${minimo} AND ${LIMITE_TEXTO_FINANCEIRO}`;
const dinheiro = (coluna: string, minimo = 0) =>
  `${coluna} BETWEEN ${minimo} AND ${LIMITE_CENTAVOS}`;
const mes = (coluna: string) =>
  `${coluna} GLOB '[1-9][0-9][0-9][0-9]-[0-9][0-9]' AND substr(${coluna}, 6, 2) BETWEEN '01' AND '12'`;
const data = (coluna: string) =>
  `${coluna} GLOB '[1-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(${coluna}, '+0 days') IS ${coluna}`;

const regras = [
  {
    tabela: 'cartoes',
    condicao: (p: string) => [
      texto(p + 'id'),
      texto(p + 'nome', 2),
      texto(p + 'cor'),
      `(${p}limite_centavos IS NULL OR (${dinheiro(p + 'limite_centavos')}))`,
    ],
  },
  {
    tabela: 'gastos_fixos',
    condicao: (p: string) => [
      texto(p + 'id'),
      texto(p + 'descricao', 2),
      texto(p + 'categoria'),
      texto(p + 'metodo_pagamento'),
      dinheiro(p + 'valor_centavos', 1),
      p + 'dia_vencimento BETWEEN 1 AND 31',
      `(${p}vigente_ate IS NULL OR (${mes(p + 'vigente_ate')}))`,
    ],
  },
  {
    tabela: 'transacoes',
    condicao: (p: string) => [
      texto(p + 'id'),
      texto(p + 'descricao', 2),
      texto(p + 'categoria'),
      texto(p + 'metodo_pagamento'),
      dinheiro(p + 'valor_centavos', 1),
      data(p + 'data'),
      `(${p}origem_fixo_id IS NULL OR ((${texto(p + 'origem_fixo_id')}) AND ${p}tipo = 'despesa'))`,
    ],
  },
  {
    tabela: 'configuracoes',
    condicao: (p: string) => [
      dinheiro(p + 'renda_mensal_centavos'),
      dinheiro(p + 'dinheiro_guardado_centavos'),
      dinheiro(p + 'objetivo_financeiro_centavos'),
      p + 'meta_economia_porcentagem BETWEEN 0 AND 100',
    ],
  },
];

interface BancoConsultavel {
  selectValue(sql: string): unknown;
}

/** Não corrigir ou descartar dados legados automaticamente. */
export function validarRegistrosFinanceiros(
  banco: BancoConsultavel,
  competenciaSeparada = false,
): void {
  for (const regra of regras) {
    const condicao = regra.condicao('').join(' AND ');
    if (banco.selectValue(`SELECT COUNT(*) FROM ${regra.tabela} WHERE NOT (${condicao})`) !== 0) {
      throw new Error(
        'Existem registros financeiros inválidos em ' +
          regra.tabela +
          '. Preserve a cópia de segurança para recuperação.',
      );
    }
  }
  if (
    banco.selectValue(
      competenciaSeparada
        ? 'SELECT COUNT(*) FROM (SELECT origem_fixo_id, coalesce(competencia_fixo, substr(data, 1, 7)) FROM transacoes WHERE origem_fixo_id IS NOT NULL GROUP BY origem_fixo_id, coalesce(competencia_fixo, substr(data, 1, 7)) HAVING COUNT(*) > 1)'
        : 'SELECT COUNT(*) FROM (SELECT origem_fixo_id, substr(data, 1, 7) FROM transacoes WHERE origem_fixo_id IS NOT NULL GROUP BY origem_fixo_id, substr(data, 1, 7) HAVING COUNT(*) > 1)',
    ) !== 0
  ) {
    throw new Error(
      'Existem pagamentos recorrentes duplicados. Preserve a cópia de segurança para recuperação.',
    );
  }
}

/** Restrições de escrita e índice único; preserva colunas, IDs e registros válidos. */
export const MIGRATION_0002 = [
  ...regras.flatMap((regra) =>
    ['INSERT', 'UPDATE'].map(
      (operacao) =>
        `CREATE TRIGGER validar_${regra.tabela}_${operacao.toLowerCase()} BEFORE ${operacao} ON ${regra.tabela}
      WHEN NOT (${regra.condicao('NEW.').join(' AND ')})
      BEGIN SELECT RAISE(ABORT, 'Registro financeiro inválido'); END;`,
    ),
  ),
  'CREATE UNIQUE INDEX idx_transacoes_fixo_competencia ON transacoes (origem_fixo_id, substr(data, 1, 7)) WHERE origem_fixo_id IS NOT NULL;',
].join('\n');
