export type PreferenciaMovimento = 'sistema' | 'completas' | 'reduzidas';

export function normalizarPreferenciaMovimento(valor: unknown): PreferenciaMovimento {
  return valor === 'completas' || valor === 'reduzidas' ? valor : 'sistema';
}

export function movimentoReduzido(
  preferencia: PreferenciaMovimento,
  sistemaReduzido: boolean,
): boolean {
  return preferencia === 'reduzidas' || (preferencia === 'sistema' && sistemaReduzido);
}
