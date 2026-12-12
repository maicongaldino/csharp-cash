import { paraCentavos, paraReais } from '../../core/repositories/conversao-monetaria';

export const LIMITE_TEXTO_FINANCEIRO = 500;

export function textoFinanceiroValido(valor: unknown, minimo = 1): valor is string {
  if (typeof valor !== 'string' || valor.includes('\0')) return false;
  const tamanho = [...valor.trim()].length;
  return tamanho >= minimo && tamanho <= LIMITE_TEXTO_FINANCEIRO;
}

/** Data civil, sem interpretar o fuso do dispositivo. */
export function competenciaValida(valor: unknown): valor is string {
  return typeof valor === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(valor);
}

export function dataCivilValida(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])-\d{2}$/.test(valor)) {
    return false;
  }
  const data = new Date(valor + 'T00:00:00Z');
  return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

export function valorMonetarioValido(valor: unknown, minimoCentavos = 0): valor is number {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < minimoCentavos / 100) {
    return false;
  }
  try {
    const centavos = paraCentavos(valor);
    paraReais(centavos);
    return centavos >= minimoCentavos;
  } catch {
    return false;
  }
}

export function diaVencimentoValido(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 1 && valor <= 31;
}

export function percentualValido(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 && valor <= 100;
}
