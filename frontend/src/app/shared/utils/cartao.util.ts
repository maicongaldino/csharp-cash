import type { Cartao } from '../models/cartao.model';

export function cartaoAtivo(cartao: Pick<Cartao, 'arquivado'>): boolean {
  return !cartao.arquivado;
}
