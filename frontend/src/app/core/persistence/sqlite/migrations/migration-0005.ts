// Limites congelados da versão 5; não dependem de validadores futuros.
const ESPACOS =
  'char(9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279)';
const texto = (coluna: string, minimo = 1) =>
  `instr(${coluna}, char(0)) = 0 AND length(trim(${coluna}, ${ESPACOS})) BETWEEN ${minimo} AND 500`;
const mes = (coluna: string) =>
  `${coluna} GLOB '[1-9][0-9][0-9][0-9]-[0-9][0-9]' AND substr(${coluna}, 6, 2) BETWEEN '01' AND '12'`;

const validarSobreposicao = (operacao: 'INSERT' | 'UPDATE') => `
  CREATE TRIGGER validar_fixo_historico_${operacao.toLowerCase()}
    BEFORE ${operacao} ON gastos_fixos_historico
    WHEN NOT EXISTS (
      SELECT 1 FROM gastos_fixos f WHERE f.id = NEW.fixo_id
        AND f.vigente_desde IS NOT NULL AND NEW.vigente_ate < f.vigente_desde
    ) OR EXISTS (
      SELECT 1 FROM gastos_fixos_historico h WHERE h.fixo_id = NEW.fixo_id
        ${operacao === 'UPDATE' ? 'AND h.rowid <> OLD.rowid' : ''}
        AND (NEW.vigente_desde IS NULL OR h.vigente_ate >= NEW.vigente_desde)
        AND (h.vigente_desde IS NULL OR NEW.vigente_ate >= h.vigente_desde)
    )
    BEGIN SELECT RAISE(ABORT, 'Sobreposição de vigências do gasto fixo'); END;
`;

/** Histórico separado, sem inventar versões ou datas anteriores à migração. */
export const MIGRATION_0005 = `
  CREATE TABLE gastos_fixos_historico (
    fixo_id TEXT NOT NULL REFERENCES gastos_fixos(id) ON DELETE CASCADE,
    descricao TEXT NOT NULL CHECK (${texto('descricao', 2)}),
    valor_centavos INTEGER NOT NULL CHECK (valor_centavos BETWEEN 1 AND 4503599627370495),
    dia_vencimento INTEGER NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
    categoria TEXT NOT NULL CHECK (${texto('categoria')}),
    metodo_pagamento TEXT NOT NULL CHECK (${texto('metodo_pagamento')}),
    vigente_ate TEXT NOT NULL CHECK (${mes('vigente_ate')}),
    vigente_desde TEXT CHECK (
      vigente_desde IS NULL OR ((${mes('vigente_desde')}) AND vigente_desde <= vigente_ate)
    ),
    PRIMARY KEY (fixo_id, vigente_ate)
  ) STRICT;

  ${validarSobreposicao('INSERT')}
  ${validarSobreposicao('UPDATE')}

  CREATE TRIGGER validar_vigencia_fixo_historico BEFORE UPDATE OF vigente_desde ON gastos_fixos
    WHEN EXISTS (
      SELECT 1 FROM gastos_fixos_historico h WHERE h.fixo_id = OLD.id
        AND (NEW.vigente_desde IS NULL OR h.vigente_ate >= NEW.vigente_desde)
    )
    BEGIN SELECT RAISE(ABORT, 'Sobreposição de vigências do gasto fixo'); END;
`;
