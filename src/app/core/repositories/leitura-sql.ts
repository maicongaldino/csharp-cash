import type { LinhaSql } from '../persistence/sqlite/sqlite-protocol.model';

export function lerTexto(linha: LinhaSql, coluna: string): string {
  const valor = linha[coluna];
  if (typeof valor !== 'string') throw new Error('Texto inválido no banco: ' + coluna);
  return valor;
}

export function lerNumero(linha: LinhaSql, coluna: string): number {
  const valor = linha[coluna];
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new Error('Número inválido no banco: ' + coluna);
  }
  return valor;
}
