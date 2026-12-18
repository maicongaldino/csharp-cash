/** Acrescenta o nome opcional sem modificar os dados financeiros existentes. */
export const MIGRATION_0006 = `
ALTER TABLE configuracoes ADD COLUMN nome_objetivo_financeiro TEXT NOT NULL DEFAULT ''
  CHECK (
    length(nome_objetivo_financeiro) <= 80
    AND instr(nome_objetivo_financeiro, char(0)) = 0
    AND nome_objetivo_financeiro NOT GLOB ('*[' || char(1) || '-' || char(31) || char(127) || '-' || char(159) || ']*')
    AND nome_objetivo_financeiro = trim(nome_objetivo_financeiro, char(9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279))
  );
`;
