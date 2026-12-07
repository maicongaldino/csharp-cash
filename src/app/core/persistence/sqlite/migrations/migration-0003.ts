/** Preserva o histórico de cartões e a vigência conhecida das recorrências. */
export const MIGRATION_0003 = `
  ALTER TABLE cartoes ADD COLUMN arquivado INTEGER NOT NULL DEFAULT 0 CHECK (arquivado IN (0, 1));
  ALTER TABLE gastos_fixos ADD COLUMN vigente_desde TEXT CHECK (
    vigente_desde IS NULL OR (
      vigente_desde GLOB '[1-9][0-9][0-9][0-9]-[0-9][0-9]'
      AND substr(vigente_desde, 6, 2) BETWEEN '01' AND '12'
      AND (vigente_ate IS NULL OR vigente_desde <= vigente_ate)
    )
  );
`;
