import { paraCentavos, paraReais } from './monetario.util';

export type VereditoParcelamento = 'invalido' | 'avista' | 'parcelado' | 'empate';

export interface ParametrosSimulacaoParcelamento {
  valorCompra: number;
  descontoAvistaPercentual: number;
  numeroParcelas: number;
  rendimentoAnualPercentual: number;
}

export interface LinhaMesParcelamento {
  mes: number;
  saldoInicial: number;
  rendimentoMes: number;
  parcelaPaga: number;
  saldoFinal: number;
}

export interface ResultadoSimulacaoParcelamento {
  veredito: VereditoParcelamento;
  valorCompra: number;
  descontoAvistaPercentual: number;
  descontoAvistaValor: number;
  valorAvista: number;
  numeroParcelas: number;
  valorParcela: number;
  totalParcelado: number;
  rendimentoAnualPercentual: number;
  rendimentoTotalParcelado: number;
  custoEfetivoParcelado: number;
  economiaLiquida: number;
  descontoEquilibrioPercentual: number;
  meses: LinhaMesParcelamento[];
}

function sanitizarValor(valor: number): number {
  if (!Number.isFinite(valor) || valor < 0) return 0;
  return Math.min(valor, 1_000_000_000);
}

function sanitizarPercentual(valor: number, maximo: number): number {
  if (!Number.isFinite(valor) || valor <= 0) return 0;
  return Math.min(valor, maximo);
}

function sanitizarParcelas(valor: number): number {
  if (!Number.isFinite(valor) || valor < 1) return 1;
  return Math.min(48, Math.max(1, Math.round(valor)));
}

export function simularAvistaVsParcelado(
  parametros: ParametrosSimulacaoParcelamento,
): ResultadoSimulacaoParcelamento {
  const valorCompraCentavos = paraCentavos(sanitizarValor(parametros.valorCompra));
  const descontoPct = sanitizarPercentual(parametros.descontoAvistaPercentual, 99);
  const numeroParcelas = sanitizarParcelas(parametros.numeroParcelas);
  const taxaAnual = sanitizarPercentual(parametros.rendimentoAnualPercentual, 100);

  if (valorCompraCentavos === 0) {
    return {
      veredito: 'invalido',
      valorCompra: 0,
      descontoAvistaPercentual: descontoPct,
      descontoAvistaValor: 0,
      valorAvista: 0,
      numeroParcelas,
      valorParcela: 0,
      totalParcelado: 0,
      rendimentoAnualPercentual: taxaAnual,
      rendimentoTotalParcelado: 0,
      custoEfetivoParcelado: 0,
      economiaLiquida: 0,
      descontoEquilibrioPercentual: 0,
      meses: [],
    };
  }

  const descontoCentavos = Math.round(valorCompraCentavos * (descontoPct / 100));
  const valorAvistaCentavos = Math.max(0, valorCompraCentavos - descontoCentavos);
  const taxaMensal = taxaAnual > 0 ? Math.pow(1 + taxaAnual / 100, 1 / 12) - 1 : 0;

  const parcelaBase = Math.floor(valorCompraCentavos / numeroParcelas);
  const restoParcelas = valorCompraCentavos - parcelaBase * numeroParcelas;

  const meses: LinhaMesParcelamento[] = [];
  let saldoAplicado = valorCompraCentavos;
  let rendimentoTotalCentavos = 0;

  for (let mes = 1; mes <= numeroParcelas; mes++) {
    const saldoInicial = saldoAplicado;
    const rendimentoMes = Math.round(saldoInicial * taxaMensal);
    const parcelaMes = mes === numeroParcelas ? parcelaBase + restoParcelas : parcelaBase;
    const saldoFinal = Math.max(0, saldoInicial + rendimentoMes - parcelaMes);

    rendimentoTotalCentavos += rendimentoMes;
    saldoAplicado = saldoFinal;

    meses.push({
      mes,
      saldoInicial: paraReais(saldoInicial),
      rendimentoMes: paraReais(rendimentoMes),
      parcelaPaga: paraReais(parcelaMes),
      saldoFinal: paraReais(saldoFinal),
    });
  }

  const custoEfetivoParceladoCentavos = Math.max(0, valorCompraCentavos - rendimentoTotalCentavos);
  const diferencaCentavos = descontoCentavos - rendimentoTotalCentavos;

  let veredito: VereditoParcelamento = 'empate';
  if (diferencaCentavos > 0) veredito = 'avista';
  else if (diferencaCentavos < 0) veredito = 'parcelado';

  const descontoEquilibrioPercentual = Number(
    ((rendimentoTotalCentavos / valorCompraCentavos) * 100).toFixed(1),
  );

  return {
    veredito,
    valorCompra: paraReais(valorCompraCentavos),
    descontoAvistaPercentual: Number(descontoPct.toFixed(1)),
    descontoAvistaValor: paraReais(descontoCentavos),
    valorAvista: paraReais(valorAvistaCentavos),
    numeroParcelas,
    valorParcela: paraReais(Math.round(valorCompraCentavos / numeroParcelas)),
    totalParcelado: paraReais(valorCompraCentavos),
    rendimentoAnualPercentual: Number(taxaAnual.toFixed(2)),
    rendimentoTotalParcelado: paraReais(rendimentoTotalCentavos),
    custoEfetivoParcelado: paraReais(custoEfetivoParceladoCentavos),
    economiaLiquida: paraReais(Math.abs(diferencaCentavos)),
    descontoEquilibrioPercentual,
    meses,
  };
}
