import { paraCentavos, paraReais } from './monetario.util';
import { calcularProjecaoComAporte } from './objetivo-financeiro.util';

export type EstadoSimulacaoObjetivo =
  'sem-objetivo' | 'alcancado' | 'sem-aporte' | 'prazo-longo' | 'projetavel';

export interface ParametrosSimulacaoObjetivo {
  valorMeta: number;
  valorGuardado: number;
  aporteMensal: number;
  rendimentoAnualPercentual: number;
  dataBase?: Date;
}

export interface PontoEvolucaoObjetivo {
  mes: number;
  rotuloMes: string;
  saldoAcumulado: number;
  totalAportado: number;
  totalRendimentos: number;
  rendimentoMes: number;
  aporteMes: number;
}

export interface InsightAceleracaoObjetivo {
  incrementoMensal: number;
  novoAporteMensal: number;
  novoPrazoMeses: number;
  mesesEconomizados: number;
}

export interface ResultadoSimulacaoObjetivo {
  estado: EstadoSimulacaoObjetivo;
  valorMeta: number;
  valorGuardado: number;
  aporteMensal: number;
  rendimentoAnualPercentual: number;
  restante: number;
  meses: number | null;
  prazoFormatado: string;
  mesAnoConquista: string | null;
  saldoFinal: number;
  totalAportado: number;
  totalRendimentos: number;
  percentualGuardado: number;
  percentualAportado: number;
  percentualRendimento: number;
  evolucao: PontoEvolucaoObjetivo[];
  aceleracao: InsightAceleracaoObjetivo | null;
}

const LIMITE_MESES_SIMULACAO = 600;
const INCREMENTO_ACELERACAO_PADRAO = 200;

const NOMES_MESES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

const MESES_CURTOS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export function formatarPrazoMeses(meses: number | null): string {
  if (meses === null) return 'Indeterminado';
  if (meses <= 0) return 'Meta já alcançada';
  const anos = Math.floor(meses / 12);
  const restoMeses = meses % 12;
  if (anos === 0) return restoMeses === 1 ? '1 mês' : `${restoMeses} meses`;
  const textoAnos = anos === 1 ? '1 ano' : `${anos} anos`;
  if (restoMeses === 0) return textoAnos;
  const textoMeses = restoMeses === 1 ? '1 mês' : `${restoMeses} meses`;
  return `${textoAnos} e ${textoMeses}`;
}

export function formatarMesAnoFuturo(dataBase: Date, meses: number): string {
  const destino = new Date(dataBase.getFullYear(), dataBase.getMonth() + meses, 1);
  return `${NOMES_MESES_PT[destino.getMonth()]} de ${destino.getFullYear()}`;
}

function formatarRotuloCurto(dataBase: Date, meses: number): string {
  const destino = new Date(dataBase.getFullYear(), dataBase.getMonth() + meses, 1);
  const anoCurto = String(destino.getFullYear()).slice(-2);
  return `${MESES_CURTOS_PT[destino.getMonth()]}/${anoCurto}`;
}

function sanitizarValorMonetario(valor: number): number {
  if (!Number.isFinite(valor) || valor < 0) return 0;
  return Math.min(valor, 1_000_000_000);
}

function sanitizarTaxaAnual(taxa: number): number {
  if (!Number.isFinite(taxa) || taxa <= 0) return 0;
  return Math.min(taxa, 100);
}

function calcularNucleoObjetivo(
  metaCentavos: number,
  guardadoCentavos: number,
  aporteCentavos: number,
  taxaAnual: number,
  dataBase: Date,
): {
  estado: EstadoSimulacaoObjetivo;
  meses: number | null;
  saldoFinalCentavos: number;
  totalAportadoCentavos: number;
  totalRendimentosCentavos: number;
  evolucao: PontoEvolucaoObjetivo[];
} {
  if (metaCentavos === 0) {
    return {
      estado: 'sem-objetivo',
      meses: null,
      saldoFinalCentavos: guardadoCentavos,
      totalAportadoCentavos: 0,
      totalRendimentosCentavos: 0,
      evolucao: [],
    };
  }

  if (guardadoCentavos >= metaCentavos) {
    return {
      estado: 'alcancado',
      meses: 0,
      saldoFinalCentavos: guardadoCentavos,
      totalAportadoCentavos: 0,
      totalRendimentosCentavos: 0,
      evolucao: [
        {
          mes: 0,
          rotuloMes: formatarRotuloCurto(dataBase, 0),
          saldoAcumulado: paraReais(guardadoCentavos),
          totalAportado: 0,
          totalRendimentos: 0,
          rendimentoMes: 0,
          aporteMes: 0,
        },
      ],
    };
  }

  if (aporteCentavos === 0 && (taxaAnual === 0 || guardadoCentavos === 0)) {
    return {
      estado: 'sem-aporte',
      meses: null,
      saldoFinalCentavos: guardadoCentavos,
      totalAportadoCentavos: 0,
      totalRendimentosCentavos: 0,
      evolucao: [],
    };
  }

  if (taxaAnual === 0) {
    const projecao = calcularProjecaoComAporte(
      paraReais(metaCentavos),
      paraReais(guardadoCentavos),
      paraReais(aporteCentavos),
    );
    if (projecao.meses === null) {
      return {
        estado: 'sem-aporte',
        meses: null,
        saldoFinalCentavos: guardadoCentavos,
        totalAportadoCentavos: 0,
        totalRendimentosCentavos: 0,
        evolucao: [],
      };
    }
    if (projecao.meses > LIMITE_MESES_SIMULACAO) {
      return {
        estado: 'prazo-longo',
        meses: null,
        saldoFinalCentavos: guardadoCentavos,
        totalAportadoCentavos: 0,
        totalRendimentosCentavos: 0,
        evolucao: [],
      };
    }

    const evolucao: PontoEvolucaoObjetivo[] = [];
    let saldo = guardadoCentavos;
    let totalAportado = 0;

    for (let mes = 1; mes <= projecao.meses; mes++) {
      const falta = metaCentavos - saldo;
      const aporteMes = Math.min(aporteCentavos, falta);
      saldo += aporteMes;
      totalAportado += aporteMes;
      evolucao.push({
        mes,
        rotuloMes: formatarRotuloCurto(dataBase, mes),
        saldoAcumulado: paraReais(saldo),
        totalAportado: paraReais(totalAportado),
        totalRendimentos: 0,
        rendimentoMes: 0,
        aporteMes: paraReais(aporteMes),
      });
    }

    return {
      estado: 'projetavel',
      meses: projecao.meses,
      saldoFinalCentavos: saldo,
      totalAportadoCentavos: totalAportado,
      totalRendimentosCentavos: 0,
      evolucao,
    };
  }

  const taxaMensal = Math.pow(1 + taxaAnual / 100, 1 / 12) - 1;
  const evolucao: PontoEvolucaoObjetivo[] = [];
  let saldo = guardadoCentavos;
  let totalAportado = 0;
  let totalRendimentos = 0;

  for (let mes = 1; mes <= LIMITE_MESES_SIMULACAO; mes++) {
    const rendimentoMes = Math.round(saldo * taxaMensal);
    saldo += rendimentoMes;
    totalRendimentos += rendimentoMes;

    const falta = Math.max(0, metaCentavos - saldo);
    const aporteMes = Math.min(aporteCentavos, falta);
    saldo += aporteMes;
    totalAportado += aporteMes;

    evolucao.push({
      mes,
      rotuloMes: formatarRotuloCurto(dataBase, mes),
      saldoAcumulado: paraReais(saldo),
      totalAportado: paraReais(totalAportado),
      totalRendimentos: paraReais(totalRendimentos),
      rendimentoMes: paraReais(rendimentoMes),
      aporteMes: paraReais(aporteMes),
    });

    if (saldo >= metaCentavos) {
      return {
        estado: 'projetavel',
        meses: mes,
        saldoFinalCentavos: saldo,
        totalAportadoCentavos: totalAportado,
        totalRendimentosCentavos: totalRendimentos,
        evolucao,
      };
    }
  }

  return {
    estado: 'prazo-longo',
    meses: null,
    saldoFinalCentavos: saldo,
    totalAportadoCentavos: totalAportado,
    totalRendimentosCentavos: totalRendimentos,
    evolucao: [],
  };
}

export function simularObjetivoFinanceiro(
  parametros: ParametrosSimulacaoObjetivo,
): ResultadoSimulacaoObjetivo {
  const dataBase = parametros.dataBase ?? new Date();
  const metaCentavos = paraCentavos(sanitizarValorMonetario(parametros.valorMeta));
  const guardadoCentavos = paraCentavos(sanitizarValorMonetario(parametros.valorGuardado));
  const aporteCentavos = paraCentavos(sanitizarValorMonetario(parametros.aporteMensal));
  const taxaAnual = sanitizarTaxaAnual(parametros.rendimentoAnualPercentual);

  const nucleo = calcularNucleoObjetivo(
    metaCentavos,
    guardadoCentavos,
    aporteCentavos,
    taxaAnual,
    dataBase,
  );

  const restanteCentavos = Math.max(0, metaCentavos - guardadoCentavos);
  const baseComposicao = Math.max(metaCentavos, nucleo.saldoFinalCentavos, 1);

  let percentualGuardado = 0;
  let percentualAportado = 0;
  let percentualRendimento = 0;

  if (metaCentavos > 0) {
    if (nucleo.estado === 'alcancado') {
      percentualGuardado = 100;
    } else if (nucleo.estado === 'projetavel') {
      percentualGuardado = Math.min(
        100,
        Number(((guardadoCentavos / baseComposicao) * 100).toFixed(1)),
      );
      percentualRendimento = Math.min(
        Math.max(0, 100 - percentualGuardado),
        Number(((nucleo.totalRendimentosCentavos / baseComposicao) * 100).toFixed(1)),
      );
      percentualAportado = Number(
        Math.max(0, 100 - percentualGuardado - percentualRendimento).toFixed(1),
      );
    } else {
      percentualGuardado = Math.min(
        100,
        Number(((guardadoCentavos / metaCentavos) * 100).toFixed(1)),
      );
    }
  }

  let aceleracao: InsightAceleracaoObjetivo | null = null;
  if (nucleo.estado === 'projetavel' && nucleo.meses !== null && nucleo.meses > 1) {
    const incrementoCentavos = paraCentavos(INCREMENTO_ACELERACAO_PADRAO);
    const simulacaoAcelerada = calcularNucleoObjetivo(
      metaCentavos,
      guardadoCentavos,
      aporteCentavos + incrementoCentavos,
      taxaAnual,
      dataBase,
    );
    if (
      simulacaoAcelerada.estado === 'projetavel' &&
      simulacaoAcelerada.meses !== null &&
      simulacaoAcelerada.meses < nucleo.meses
    ) {
      aceleracao = {
        incrementoMensal: INCREMENTO_ACELERACAO_PADRAO,
        novoAporteMensal: paraReais(aporteCentavos + incrementoCentavos),
        novoPrazoMeses: simulacaoAcelerada.meses,
        mesesEconomizados: nucleo.meses - simulacaoAcelerada.meses,
      };
    }
  }

  return {
    estado: nucleo.estado,
    valorMeta: paraReais(metaCentavos),
    valorGuardado: paraReais(guardadoCentavos),
    aporteMensal: paraReais(aporteCentavos),
    rendimentoAnualPercentual: taxaAnual,
    restante: paraReais(restanteCentavos),
    meses: nucleo.meses,
    prazoFormatado:
      nucleo.estado === 'prazo-longo' ? 'Mais de 50 anos' : formatarPrazoMeses(nucleo.meses),
    mesAnoConquista:
      nucleo.estado === 'projetavel' && nucleo.meses !== null
        ? formatarMesAnoFuturo(dataBase, nucleo.meses)
        : null,
    saldoFinal: paraReais(nucleo.saldoFinalCentavos),
    totalAportado: paraReais(nucleo.totalAportadoCentavos),
    totalRendimentos: paraReais(nucleo.totalRendimentosCentavos),
    percentualGuardado,
    percentualAportado,
    percentualRendimento,
    evolucao: nucleo.evolucao,
    aceleracao,
  };
}
