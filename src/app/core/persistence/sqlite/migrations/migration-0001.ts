/** Schema inicial do C#ASH. Valores monetários são armazenados em centavos. */
export const MIGRATION_0001 = `
  CREATE TABLE cartoes (
    id TEXT PRIMARY KEY NOT NULL,
    nome TEXT NOT NULL,
    limite_centavos INTEGER CHECK (limite_centavos BETWEEN 0 AND 9007199254740991),
    cor TEXT NOT NULL
  ) STRICT;

  CREATE TABLE gastos_fixos (
    id TEXT PRIMARY KEY NOT NULL,
    descricao TEXT NOT NULL,
    valor_centavos INTEGER NOT NULL CHECK (valor_centavos BETWEEN 0 AND 9007199254740991),
    dia_vencimento INTEGER NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
    categoria TEXT NOT NULL,
    metodo_pagamento TEXT NOT NULL,
    vigente_ate TEXT
  ) STRICT;

  CREATE TABLE transacoes (
    id TEXT PRIMARY KEY NOT NULL,
    descricao TEXT NOT NULL,
    valor_centavos INTEGER NOT NULL CHECK (valor_centavos BETWEEN 0 AND 9007199254740991),
    data TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('receita', 'despesa')),
    categoria TEXT NOT NULL,
    metodo_pagamento TEXT NOT NULL,
    origem_fixo_id TEXT
  ) STRICT;

  CREATE INDEX idx_transacoes_data ON transacoes (data);
  CREATE INDEX idx_transacoes_origem_fixo_data ON transacoes (origem_fixo_id, data);

  CREATE TABLE configuracoes (
    id TEXT PRIMARY KEY NOT NULL CHECK (id = 'config'),
    renda_mensal_centavos INTEGER NOT NULL CHECK (renda_mensal_centavos BETWEEN 0 AND 9007199254740991),
    meta_economia_porcentagem REAL NOT NULL,
    dinheiro_guardado_centavos INTEGER NOT NULL CHECK (dinheiro_guardado_centavos BETWEEN 0 AND 9007199254740991),
    objetivo_financeiro_centavos INTEGER NOT NULL CHECK (objetivo_financeiro_centavos BETWEEN 0 AND 9007199254740991)
  ) STRICT;

  INSERT INTO configuracoes VALUES ('config', 0, 10, 0, 0);
`;
