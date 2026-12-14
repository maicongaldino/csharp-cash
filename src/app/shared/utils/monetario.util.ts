// A UI ainda usa number em reais. Abaixo de 2^52 centavos, a resolução é inferior
// a um centavo inclusive após dividir por 100, permitindo ida e volta sem perda.
export const LIMITE_CENTAVOS = 4_503_599_627_370_495;

/** Representa o decimal sem realizar multiplicações de ponto flutuante. */
function decomporDecimal(valor: number): { coeficiente: bigint; expoente: number } {
  const [mantissa, expoente = '0'] = valor.toString().split('e');
  const [inteira, fracao = ''] = mantissa.split('.');
  return {
    coeficiente: BigInt(inteira + fracao),
    expoente: Number(expoente) - fracao.length,
  };
}

/** Arredondamento decimal explícito: meio centavo arredonda para cima. */
export function paraCentavos(valor: number): number {
  if (!Number.isFinite(valor) || valor < 0) throw new Error('Valor monetário inválido.');
  // Valores já normalizados são comuns na leitura do banco. A ida e volta exata
  // e o teto conservador garantem que o caminho rápido não altera o arredondamento.
  if (valor <= 1_000_000_000) {
    const direto = Math.round(valor * 100);
    if (valor === direto / 100) return direto || 0;
  }
  const { coeficiente, expoente } = decomporDecimal(valor);
  const deslocamento = expoente + 2;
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

function centavosComSinal(valor: number): number {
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

/** Calcula a parcela percentual em centavos e arredonda somente o resultado final. */
export function calcularPercentualMonetario(valor: number, percentual: number): number {
  if (!Number.isFinite(percentual) || percentual < 0 || percentual > 100) {
    throw new Error('Percentual inválido.');
  }

  const centavos = BigInt(paraCentavos(valor));
  const { coeficiente, expoente } = decomporDecimal(percentual);
  const deslocamento = expoente - 2;
  const numerador = centavos * coeficiente;
  if (deslocamento >= 0) {
    return paraReais(Number(numerador * 10n ** BigInt(deslocamento)));
  }

  const divisor = 10n ** BigInt(-deslocamento);
  return paraReais(Number((numerador + divisor / 2n) / divisor));
}
