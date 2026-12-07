export interface CondicoesGastoFixo {
  descricao: string;
  valor: number;
  diaVencimento: number;
  categoria: string;
  metodoPagamento: string;
  vigenteAte?: string;
  /** Ausente em registros legados cuja competência inicial é desconhecida. */
  vigenteDesde?: string;
}

export interface GastoFixo extends CondicoesGastoFixo {
  id: string;
  /** Condições encerradas por reajustes, preservadas por competência. */
  historico?: CondicoesGastoFixo[];
}
