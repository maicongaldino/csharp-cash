import { calcularPercentualMonetario, paraCentavos, paraReais } from './monetario.util';

export interface ProjecaoObjetivo {
  estado: 'sem-objetivo' | 'sem-aporte' | 'alcancado' | 'projetavel';
  restante: number;
  aporteMensal: number;
  aporteFinal: number | null;
  progresso: number;
  meses: number | null;
}

/** Divisão inteira com teto, para nunca subestimar o aporte ou o prazo. */
function dividirArredondandoParaCima(numerador: number, denominador: number): number {
  const divisor = BigInt(denominador);
  return Number((BigInt(numerador) + divisor - 1n) / divisor);
}

/** Projeta aportes constantes, sem rendimentos. O progresso usa apenas o saldo informado. */
export function calcularProjecaoObjetivo(
  rendaMensal: number,
  objetivo: number,
  guardado: number,
  percentual: number,
): ProjecaoObjetivo {
  return calcularProjecaoComAporte(
    objetivo,
    guardado,
    calcularPercentualMonetario(rendaMensal, percentual),
  );
}

/** Projeta também cenários cujo aporte foi determinado pelo prazo. */
export function calcularProjecaoComAporte(
  objetivo: number,
  guardado: number,
  aporteMensal: number,
): ProjecaoObjetivo {
  const alvo = paraCentavos(objetivo);
  const saldo = paraCentavos(guardado);
  const aporte = paraCentavos(aporteMensal);
  aporteMensal = paraReais(aporte);
  const faltante = Math.max(0, alvo - saldo);
  const restante = paraReais(faltante);
  const progresso = alvo > 0 ? Math.min(100, (saldo / alvo) * 100) : 0;

  const base = { restante, aporteMensal, progresso, aporteFinal: null };
  if (alvo === 0) return { ...base, estado: 'sem-objetivo', meses: null };
  if (faltante === 0) return { ...base, estado: 'alcancado', meses: 0 };
  if (aporte === 0) return { ...base, estado: 'sem-aporte', meses: null };

  const meses = dividirArredondandoParaCima(faltante, aporte);

  return {
    ...base,
    estado: 'projetavel',
    meses,
    aporteFinal: paraReais(faltante - (meses - 1) * aporte),
  };
}

/** Aporte mínimo mensal, em reais, que alcança o valor no prazo informado. */
export function calcularAporteParaPrazo(objetivo: number, guardado: number, meses: number): number {
  if (!Number.isSafeInteger(meses) || meses <= 0) throw new Error('Prazo inválido.');
  const restante = Math.max(0, paraCentavos(objetivo) - paraCentavos(guardado));
  return paraReais(dividirArredondandoParaCima(restante, meses));
}

/** Marcos realmente cruzados por um aumento do valor guardado, sem alteração do objetivo. */
export function marcosCruzados(
  anterior: {
    nomeObjetivoFinanceiro: string;
    objetivoFinanceiro: number;
    dinheiroGuardadoAtual: number;
  },
  atual: {
    nomeObjetivoFinanceiro: string;
    objetivoFinanceiro: number;
    dinheiroGuardadoAtual: number;
  },
): number[] {
  if (
    anterior.nomeObjetivoFinanceiro !== atual.nomeObjetivoFinanceiro ||
    anterior.objetivoFinanceiro !== atual.objetivoFinanceiro ||
    atual.objetivoFinanceiro <= 0 ||
    atual.dinheiroGuardadoAtual <= anterior.dinheiroGuardadoAtual
  )
    return [];

  const alvo = BigInt(paraCentavos(atual.objetivoFinanceiro));
  const antes = BigInt(paraCentavos(anterior.dinheiroGuardadoAtual)) * 100n;
  const depois = BigInt(paraCentavos(atual.dinheiroGuardadoAtual)) * 100n;
  return [25, 50, 75, 100].filter((marco) => {
    const limite = alvo * BigInt(marco);
    return antes < limite && depois >= limite;
  });
}

/** Menor percentual em décimos que cobre o aporte, respeitando o arredondamento monetário. */
export function calcularPercentualParaAporte(
  rendaMensal: number,
  aporteMensal: number,
): number | null {
  const renda = paraCentavos(rendaMensal);
  const aporte = paraCentavos(aporteMensal);
  if (aporte === 0) return 0;
  if (aporte > renda) return null;
  let minimo = 0;
  let maximo = 1000;
  while (minimo < maximo) {
    const meio = Math.floor((minimo + maximo) / 2);
    if (paraCentavos(calcularPercentualMonetario(rendaMensal, meio / 10)) >= aporte) {
      maximo = meio;
    } else {
      minimo = meio + 1;
    }
  }
  return minimo / 10;
}
