import {
  calcularPercentualMonetario,
  paraCentavos,
  paraReais,
  reaisComSinal,
} from './monetario.util';

export type SaudeOrcamento = 'sem-renda' | 'equilibrado' | 'atencao' | 'critico';

export interface ParametrosSimulacaoOrcamento {
  rendaMensal: number;
  gastosFixos: number;
  metaEconomiaPercentual: number;
}

export interface ResultadoSimulacaoOrcamento {
  saude: SaudeOrcamento;
  rotuloSaude: string;
  descricaoSaude: string;
  rendaMensal: number;
  gastosFixos: number;
  metaEconomiaPercentual: number;
  metaEconomiaValor: number;
  livreMensal: number;
  livreSemanal: number;
  economiaAnual: number;
  percentualFixos: number;
  percentualMeta: number;
  percentualLivre: number;
  barraFixosPct: number;
  barraMetaPct: number;
  barraLivrePct: number;
  excedenteMensal: number;
  reducaoFixosSugerida: number;
}

const SEMANAS_POR_MES = 4.33;

function sanitizarValor(valor: number): number {
  if (!Number.isFinite(valor) || valor < 0) return 0;
  return Math.min(valor, 1_000_000_000);
}

function sanitizarPercentual(valor: number): number {
  if (!Number.isFinite(valor) || valor <= 0) return 0;
  return Math.min(100, valor);
}

export function simularRaioXOrcamento(
  parametros: ParametrosSimulacaoOrcamento,
): ResultadoSimulacaoOrcamento {
  const rendaCentavos = paraCentavos(sanitizarValor(parametros.rendaMensal));
  const fixosCentavos = paraCentavos(sanitizarValor(parametros.gastosFixos));
  const metaPct = Number(sanitizarPercentual(parametros.metaEconomiaPercentual).toFixed(1));

  if (rendaCentavos === 0) {
    return {
      saude: 'sem-renda',
      rotuloSaude: 'Informe sua renda',
      descricaoSaude: 'Digite sua renda mensal líquida para calcular o raio-x do orçamento.',
      rendaMensal: 0,
      gastosFixos: paraReais(fixosCentavos),
      metaEconomiaPercentual: metaPct,
      metaEconomiaValor: 0,
      livreMensal: 0,
      livreSemanal: 0,
      economiaAnual: 0,
      percentualFixos: 0,
      percentualMeta: metaPct,
      percentualLivre: 0,
      barraFixosPct: 0,
      barraMetaPct: 0,
      barraLivrePct: 0,
      excedenteMensal: 0,
      reducaoFixosSugerida: 0,
    };
  }

  const rendaReais = paraReais(rendaCentavos);
  const metaValorReais = calcularPercentualMonetario(rendaReais, metaPct);
  const metaCentavos = paraCentavos(metaValorReais);
  const livreMensalCentavos = rendaCentavos - fixosCentavos - metaCentavos;
  const livreSemanalCentavos = Math.round(livreMensalCentavos / SEMANAS_POR_MES);
  const economiaAnualCentavos = metaCentavos * 12;

  const percentualFixos = Number(((fixosCentavos / rendaCentavos) * 100).toFixed(1));
  const percentualLivre = Number(((livreMensalCentavos / rendaCentavos) * 100).toFixed(1));
  const excedenteCentavos = Math.max(0, fixosCentavos + metaCentavos - rendaCentavos);

  let saude: SaudeOrcamento;
  let rotuloSaude: string;
  let descricaoSaude: string;

  if (livreMensalCentavos < 0 || percentualFixos > 70) {
    saude = 'critico';
    rotuloSaude = 'Crítico';
    descricaoSaude =
      livreMensalCentavos < 0
        ? 'Seus gastos fixos e a meta de economia ultrapassam sua renda mensal.'
        : 'Mais de 70% da sua renda está comprometida com gastos fixos.';
  } else if (percentualFixos > 50 || percentualLivre < 10) {
    saude = 'atencao';
    rotuloSaude = 'Atenção';
    descricaoSaude =
      percentualFixos > 50
        ? 'Seus gastos fixos estão acima da referência saudável de 50% da renda.'
        : 'Sua folga para gastos variáveis está apertada para imprevistos no mês.';
  } else {
    saude = 'equilibrado';
    rotuloSaude = 'Equilibrado';
    descricaoSaude =
      'Seus gastos fixos estão sob controle e há boa margem para a meta e gastos do dia a dia.';
  }

  const tetoFixosSaudavelCentavos = Math.floor(rendaCentavos * 0.5);
  const reducaoParaMeta50 = Math.max(0, fixosCentavos - tetoFixosSaudavelCentavos);
  const reducaoParaCobrirDeficit = excedenteCentavos;
  const reducaoFixosSugeridaCentavos =
    saude === 'equilibrado' ? 0 : Math.max(reducaoParaMeta50, reducaoParaCobrirDeficit);

  const totalBaseBarra = Math.max(rendaCentavos, fixosCentavos + metaCentavos);
  const barraFixosPct = Number(((fixosCentavos / totalBaseBarra) * 100).toFixed(1));
  const barraMetaPct = Number(((metaCentavos / totalBaseBarra) * 100).toFixed(1));
  const barraLivrePct = Number(Math.max(0, 100 - barraFixosPct - barraMetaPct).toFixed(1));

  return {
    saude,
    rotuloSaude,
    descricaoSaude,
    rendaMensal: rendaReais,
    gastosFixos: paraReais(fixosCentavos),
    metaEconomiaPercentual: metaPct,
    metaEconomiaValor: metaValorReais,
    livreMensal: reaisComSinal(livreMensalCentavos),
    livreSemanal: reaisComSinal(livreSemanalCentavos),
    economiaAnual: paraReais(economiaAnualCentavos),
    percentualFixos,
    percentualMeta: metaPct,
    percentualLivre,
    barraFixosPct,
    barraMetaPct,
    barraLivrePct,
    excedenteMensal: paraReais(excedenteCentavos),
    reducaoFixosSugerida: paraReais(reducaoFixosSugeridaCentavos),
  };
}
