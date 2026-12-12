import { calcularPercentualMonetario, paraCentavos, paraReais } from './monetario.util';

export interface ProjecaoObjetivo {
  estado: 'sem-objetivo' | 'sem-aporte' | 'alcancado' | 'projetavel';
  restante: number;
  aporteMensal: number;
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

  if (alvo === 0) return { estado: 'sem-objetivo', restante, aporteMensal, progresso, meses: null };
  if (faltante === 0) return { estado: 'alcancado', restante, aporteMensal, progresso, meses: 0 };
  if (aporte === 0) return { estado: 'sem-aporte', restante, aporteMensal, progresso, meses: null };

  return {
    estado: 'projetavel',
    restante,
    aporteMensal,
    progresso,
    meses: dividirArredondandoParaCima(faltante, aporte),
  };
}

/** Aporte mínimo mensal, em reais, que alcança o valor no prazo informado. */
export function calcularAporteParaPrazo(objetivo: number, guardado: number, meses: number): number {
  if (!Number.isSafeInteger(meses) || meses <= 0) throw new Error('Prazo inválido.');
  const restante = Math.max(0, paraCentavos(objetivo) - paraCentavos(guardado));
  return paraReais(dividirArredondandoParaCima(restante, meses));
}
