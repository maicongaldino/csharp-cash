/** Separa a competência recorrente da data registrada, sem reescrever legados. */
export const MIGRATION_0004 = `
  ALTER TABLE transacoes ADD COLUMN competencia_fixo TEXT CHECK (
    competencia_fixo IS NULL OR (
      origem_fixo_id IS NOT NULL
      AND competencia_fixo GLOB '[1-9][0-9][0-9][0-9]-[0-9][0-9]'
      AND substr(competencia_fixo, 6, 2) BETWEEN '01' AND '12'
    )
  );
  DROP INDEX idx_transacoes_fixo_competencia;
  CREATE UNIQUE INDEX idx_transacoes_fixo_competencia
    ON transacoes (origem_fixo_id, coalesce(competencia_fixo, substr(data, 1, 7)))
    WHERE origem_fixo_id IS NOT NULL;
`;
