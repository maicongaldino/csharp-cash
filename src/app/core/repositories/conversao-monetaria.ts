// A UI ainda usa number em reais. Abaixo de 2^52 centavos, a resolução é inferior
// a um centavo inclusive após dividir por 100, permitindo ida e volta sem perda.
export const LIMITE_CENTAVOS = 4_503_599_627_370_495;

/** Arredondamento decimal explícito: meio centavo arredonda para cima. */
export function paraCentavos(valor: number): number {
  if (!Number.isFinite(valor) || valor < 0) throw new Error('Valor monetário inválido.');
  const [mantissa, expoente = '0'] = valor.toString().split('e');
  const [inteira, fracao = ''] = mantissa.split('.');
  const coeficiente = BigInt(inteira + fracao);
  const deslocamento = Number(expoente) + 2 - fracao.length;
  let centavos: bigint;

  if (deslocamento >= 0) {
    centavos = coeficiente * 10n ** BigInt(deslocamento);
  } else {
    const divisor = 10n ** BigInt(-deslocamento);
    centavos = (coeficiente + divisor / 2n) / divisor;
  }

  const resultado = Number(centavos);
  if (!Number.isSafeInteger(resultado) || resultado > LIMITE_CENTAVOS) {
    throw new Error('Valor monetário fora do limite seguro.');
  }
  return resultado;
}

/** Rejeita valores que perderiam centavos na conversão para a interface atual. */
export function paraReais(centavos: number): number {
  if (!Number.isSafeInteger(centavos) || centavos < 0 || centavos > LIMITE_CENTAVOS) {
    throw new Error('Valor monetário inválido no banco.');
  }
  const reais = centavos / 100;
  if (paraCentavos(reais) !== centavos) {
    throw new Error('Valor monetário não representável com precisão.');
  }
  return reais;
}

export function normalizarValor(valor: number): number {
  return paraReais(paraCentavos(valor));
}

export function centavosComSinal(valor: number): number {
  return Math.sign(valor) * paraCentavos(Math.abs(valor));
}

export function reaisComSinal(centavos: number): number {
  return Math.sign(centavos) * paraReais(Math.abs(centavos));
}

/** Soma em centavos, sem acumular erros de ponto flutuante. */
export function somarCentavos(a: number, b: number): number {
  const total = a + b;
  if (
    !Number.isSafeInteger(a) ||
    !Number.isSafeInteger(b) ||
    !Number.isSafeInteger(total) ||
    Math.abs(total) > LIMITE_CENTAVOS
  ) {
    throw new Error('O total monetário ultrapassa o limite seguro.');
  }
  return total;
}

export function somarValores(valores: Iterable<number>): number {
  let centavos = 0;
  for (const valor of valores) {
    centavos = somarCentavos(centavos, centavosComSinal(valor));
  }
  return reaisComSinal(centavos);
}
