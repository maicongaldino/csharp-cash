/** Converte reais para centavos, rejeitando valores fora do intervalo seguro. */
export function paraCentavos(valor: number): number {
  const centavos = Math.round(valor * 100);
  if (!Number.isFinite(valor) || valor < 0 || !Number.isSafeInteger(centavos)) {
    throw new Error('Valor monetário inválido.');
  }
  return centavos;
}

export function paraReais(centavos: number): number {
  if (!Number.isSafeInteger(centavos) || centavos < 0) {
    throw new Error('Valor monetário inválido no banco.');
  }
  return centavos / 100;
}
