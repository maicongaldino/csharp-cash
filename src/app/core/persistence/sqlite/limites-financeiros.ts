import { LIMITE_CENTAVOS } from '../../repositories/conversao-monetaria';

interface BancoConsultavel {
  selectValue(sql: string): unknown;
}

/** Protege os totais de qualquer subconjunto dos registros usados nos gráficos. */
export function validarLimitesFinanceiros(banco: BancoConsultavel): void {
  const possuiHistorico =
    banco.selectValue(
      "SELECT COUNT(*) FROM sqlite_schema WHERE name = 'gastos_fixos_historico'",
    ) === 1;
  const consultas = [
    'SELECT COALESCE(SUM(valor_centavos), 0) FROM transacoes',
    possuiHistorico
      ? 'SELECT COALESCE(SUM(maximo), 0) FROM (SELECT MAX(valor_centavos) AS maximo FROM (SELECT id AS fixo_id, valor_centavos FROM gastos_fixos UNION ALL SELECT fixo_id, valor_centavos FROM gastos_fixos_historico) GROUP BY fixo_id)'
      : 'SELECT COALESCE(SUM(valor_centavos), 0) FROM gastos_fixos',
    'SELECT COALESCE(SUM(limite_centavos), 0) FROM cartoes',
    'SELECT MAX(renda_mensal_centavos, dinheiro_guardado_centavos, objetivo_financeiro_centavos) FROM configuracoes',
  ];
  for (const consulta of consultas) {
    const valor = banco.selectValue(consulta);
    if (
      typeof valor !== 'number' ||
      !Number.isSafeInteger(valor) ||
      valor < 0 ||
      valor > LIMITE_CENTAVOS
    ) {
      throw new Error('Os valores financeiros ultrapassam o limite de precisão.');
    }
  }
  if (
    banco.selectValue(
      "SELECT COUNT(*) FROM configuracoes WHERE id = 'config' AND meta_economia_porcentagem BETWEEN 0 AND 100",
    ) !== 1
  ) {
    throw new Error('A configuração financeira é inválida.');
  }
}
