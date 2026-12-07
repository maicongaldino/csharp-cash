export interface GastoFixo {
  id: string;
  descricao: string;
  valor: number;
  diaVencimento: number;
  categoria: string;
  metodoPagamento: string;
  vigenteAte?: string;
  /** Ausente em registros legados cuja competência inicial é desconhecida. */
  vigenteDesde?: string;
}
