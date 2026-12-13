import type { Transacao } from '../models/transacao.model';
import type { GastoFixo } from '../models/gasto-fixo.model';
import { obterAnoMesLocal, obterDataLocalISO } from './data.util';
import { LIMITE_CENTAVOS, paraCentavos, paraReais, reaisComSinal } from './monetario.util';
import { competenciaValida } from './validacao-financeira.util';
import { competenciaDoPagamento, fixoNaCompetencia } from './vigencia-fixo.util';

interface Totais {
  receita: number;
  despesa: number;
  registros: number;
}

function somar(totais: Totais, transacao: Transacao): void {
  totais[transacao.tipo] += paraCentavos(transacao.valor);
  totais.registros++;
}

function totaisVazios(): Totais {
  return { receita: 0, despesa: 0, registros: 0 };
}

/** Últimos seis meses até a referência; meses sem registros não são apresentados como zero. */
export function evolucaoMensal(transacoes: readonly Transacao[], referencia: string) {
  if (!competenciaValida(referencia)) return [];
  const [ano, mes] = referencia.split('-').map(Number);
  const grupos = new Map<string, Totais>();
  for (let i = 5; i >= 0; i--) {
    const competencia = obterAnoMesLocal(new Date(ano, mes - 1 - i, 1));
    if (competenciaValida(competencia)) grupos.set(competencia, totaisVazios());
  }
  for (const transacao of transacoes) {
    const grupo = grupos.get(transacao.data.slice(0, 7));
    if (grupo) somar(grupo, transacao);
  }
  return [...grupos].map(([competencia, total]) => ({
    competencia,
    receitas: total.registros ? paraReais(total.receita) : null,
    despesas: total.registros ? paraReais(total.despesa) : null,
  }));
}

/** Comparação de despesas registradas, com janelas equivalentes no mês em curso. */
export function compararJanelasDespesas(
  transacoes: readonly Transacao[],
  competencia: string,
  hoje: Date,
) {
  if (!competenciaValida(competencia) || competencia > obterAnoMesLocal(hoje)) return null;
  const [ano, mes] = competencia.split('-').map(Number);
  const anterior = obterAnoMesLocal(new Date(ano, mes - 2, 1));
  if (!competenciaValida(anterior)) return null;
  const parcial = competencia === obterAnoMesLocal(hoje);
  const dias = parcial ? Math.min(hoje.getDate(), new Date(ano, mes - 1, 0).getDate()) : null;
  const corte = dias === null ? '31' : String(dias).padStart(2, '0');
  const categorias = new Map<string, { anterior: number; atual: number }>();
  let totalAnterior = 0;
  let totalAtual = 0;
  let registrosAnterior = 0;
  let registrosAtual = 0;

  for (const t of transacoes) {
    const periodo = t.data.slice(0, 7);
    if ((periodo !== anterior && periodo !== competencia) || t.data.slice(8) > corte) continue;
    if (periodo === anterior) registrosAnterior++;
    else registrosAtual++;
    if (t.tipo !== 'despesa') continue;
    const grupo = categorias.get(t.categoria) ?? { anterior: 0, atual: 0 };
    const valor = paraCentavos(t.valor);
    if (periodo === anterior) {
      grupo.anterior += valor;
      totalAnterior += valor;
    } else {
      grupo.atual += valor;
      totalAtual += valor;
    }
    categorias.set(t.categoria, grupo);
  }
  if (!registrosAnterior || !registrosAtual) return null;
  const percentual = (base: number, atual: number) =>
    base > 0 ? ((atual - base) / base) * 100 : null;
  return {
    competencia,
    anterior,
    dias,
    totalAnterior: paraReais(totalAnterior),
    totalAtual: paraReais(totalAtual),
    maiorCategoria: paraReais(
      [...categorias.values()].reduce(
        (maximo, grupo) => Math.max(maximo, grupo.anterior, grupo.atual),
        1,
      ),
    ),
    percentual: percentual(totalAnterior, totalAtual),
    categorias: [...categorias]
      .map(([categoria, grupo]) => ({
        categoria,
        anterior: paraReais(grupo.anterior),
        atual: paraReais(grupo.atual),
        diferenca: reaisComSinal(grupo.atual - grupo.anterior),
        percentual: percentual(grupo.anterior, grupo.atual),
      }))
      .sort(
        (a, b) =>
          Math.abs(b.diferenca) - Math.abs(a.diferenca) || a.categoria.localeCompare(b.categoria),
      ),
  };
}

/** Calendário civil do mês, sem imputar gastos em dias sem registros. */
export function intensidadeDiaria(transacoes: readonly Transacao[], competencia: string) {
  if (!competenciaValida(competencia)) return { deslocamento: 0, dias: [] };
  const [ano, mes] = competencia.split('-').map(Number);
  const quantidade = new Date(ano, mes, 0).getDate();
  const grupos = new Map<string, number>();
  for (const t of transacoes) {
    if (t.tipo !== 'despesa' || !t.data.startsWith(competencia + '-')) continue;
    grupos.set(t.data, (grupos.get(t.data) ?? 0) + paraCentavos(t.valor));
  }
  const maximo = Math.max(1, ...grupos.values());
  const dias = Array.from({ length: quantidade }, (_, i) => {
    const data = competencia + '-' + String(i + 1).padStart(2, '0');
    const total = grupos.get(data);
    return {
      data,
      dia: i + 1,
      total: total === undefined ? null : paraReais(total),
      intensidade: total === undefined ? 0 : Math.max(1, Math.ceil((total * 4) / maximo)),
    };
  });
  return { deslocamento: (new Date(ano, mes - 1, 1).getDay() + 6) % 7, dias };
}

/** Quatro meses civis, com uma única escala de intensidade para comparar os dias. */
export function intensidadeHistorica(transacoes: readonly Transacao[], referencia: string) {
  if (!competenciaValida(referencia)) return [];
  const [ano, mes] = referencia.split('-').map(Number);
  const grupos = new Map<string, Transacao[]>();
  for (let i = 3; i >= 0; i--) {
    const competencia = obterAnoMesLocal(new Date(ano, mes - 1 - i, 1));
    if (competenciaValida(competencia)) grupos.set(competencia, []);
  }
  for (const transacao of transacoes) {
    if (transacao.tipo === 'despesa') {
      grupos.get(transacao.data.slice(0, 7))?.push(transacao);
    }
  }
  const mapas = [...grupos].map(([competencia, registros]) => ({
    competencia,
    ...intensidadeDiaria(registros, competencia),
  }));
  const maximo = Math.max(
    1,
    ...mapas.flatMap((mapa) => mapa.dias.map((dia) => paraCentavos(dia.total ?? 0))),
  );
  return mapas.map((mapa) => ({
    ...mapa,
    dias: mapa.dias.map((dia) => ({
      ...dia,
      intensidade:
        dia.total === null ? 0 : Math.max(1, Math.ceil((paraCentavos(dia.total) * 4) / maximo)),
    })),
  }));
}

/** Compromissos conhecidos do mês atual; não estima saldo bancário nem faturas. */
export function calcularCompromissosMensais(
  transacoes: readonly Transacao[],
  fixos: readonly GastoFixo[],
  rendaMensal: number,
  hoje: Date,
) {
  const competencia = obterAnoMesLocal(hoje);
  const data = obterDataLocalISO(hoje);
  const pagos = new Set<string>();
  let receitas = 0;
  let despesas = 0;
  let futuras = 0;
  let fixas = 0;
  let avulsas = 0;
  for (const t of transacoes) {
    if (
      t.tipo === 'despesa' &&
      t.origemFixoId &&
      competenciaDoPagamento(t) === competencia &&
      t.data.slice(0, 7) <= competencia
    ) {
      pagos.add(t.origemFixoId);
    }
    if (!t.data.startsWith(competencia + '-')) continue;
    const valor = paraCentavos(t.valor);
    if (t.data > data) {
      if (t.tipo === 'despesa') futuras += valor;
      continue;
    }
    if (t.tipo === 'receita') receitas += valor;
    else {
      despesas += valor;
      if (t.origemFixoId) fixas += valor;
      else avulsas += valor;
    }
  }
  let pendentes = 0;
  for (const fixo of fixos) {
    const condicoes = fixoNaCompetencia(fixo, competencia);
    if (condicoes && !pagos.has(fixo.id)) pendentes += paraCentavos(condicoes.valor);
  }
  const renda = paraCentavos(rendaMensal);
  const comprometido = BigInt(despesas) + BigInt(futuras) + BigInt(pendentes);
  const restante = BigInt(renda) - comprometido;
  const saldoProjetado = BigInt(receitas) - comprometido;
  const limite = BigInt(LIMITE_CENTAVOS);
  return {
    competencia,
    receitas: paraReais(receitas),
    despesas: paraReais(despesas),
    fixas: paraReais(fixas),
    avulsas: paraReais(avulsas),
    saldoRegistrado: reaisComSinal(receitas - despesas),
    futuras: paraReais(futuras),
    pendentes: paraReais(pendentes),
    comprometido: comprometido <= limite ? paraReais(Number(comprometido)) : null,
    percentual: renda > 0 ? (Number(comprometido) / renda) * 100 : null,
    saldoProjetado:
      saldoProjetado >= -limite && saldoProjetado <= limite
        ? reaisComSinal(Number(saldoProjetado))
        : null,
    restantePrevisto: renda > 0 && restante >= -limite ? reaisComSinal(Number(restante)) : null,
  };
}

/** Distribui todas as despesas; categorias fora do limite permanecem no denominador. */
export function distribuicaoDespesas(transacoes: readonly Transacao[], topN: number) {
  const grupos = new Map<string, number>();
  for (const t of transacoes) {
    if (t.tipo !== 'despesa') continue;
    grupos.set(t.categoria, (grupos.get(t.categoria) ?? 0) + paraCentavos(t.valor));
  }
  const ordenados = [...grupos]
    .filter(([, valor]) => valor > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const total = ordenados.reduce((soma, [, valor]) => soma + valor, 0);
  const limite = Number.isSafeInteger(topN) ? Math.max(1, topN) : 8;
  const dados: { categoria: string | null; valor: number; percentual: number }[] = ordenados
    .slice(0, limite)
    .map(([categoria, valor]) => ({
      categoria,
      valor: paraReais(valor),
      percentual: (valor / total) * 100,
    }));
  const outros = ordenados.slice(limite).reduce((soma, [, valor]) => soma + valor, 0);
  if (outros)
    dados.push({ categoria: null, valor: paraReais(outros), percentual: (outros / total) * 100 });
  return dados;
}
