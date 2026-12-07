import { LIMITE_CENTAVOS } from '../../repositories/conversao-monetaria';

interface BancoConsultavel {
  selectValue(sql: string): unknown;
}

/** Protege os totais de qualquer subconjunto dos registros usados nos gráficos. */
export function validarLimitesFinanceiros(banco: BancoConsultavel): void {
  const consultas = [
    'SELECT COALESCE(SUM(valor_centavos), 0) FROM transacoes',
    'SELECT COALESCE(SUM(valor_centavos), 0) FROM gastos_fixos',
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
