import type { Transacao } from '../models/transacao.model';
import { obterDataLocalISO } from './data.util';
import { somarValores } from './monetario.util';

export interface GrupoDiaTransacoes {
  readonly data: string;
  readonly rotulo: string;
  readonly subtitulo: string | null;
  readonly registros: readonly Transacao[];
  readonly totalDespesas: number;
  readonly totalReceitas: number;
  readonly totalLiquido: number;
}

export function obterDataRelativaISO(deltaDias: number, referencia: Date = new Date()): string {
  const base = new Date(
    referencia.getFullYear(),
    referencia.getMonth(),
    referencia.getDate() + deltaDias,
  );
  return obterDataLocalISO(base);
}

function criarDataCivilLocal(dataISO: string): Date | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataISO);
  if (!partes) return null;
  const ano = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  const data = new Date(ano, mes - 1, dia);
  if (data.getFullYear() !== ano || data.getMonth() !== mes - 1 || data.getDate() !== dia) {
    return null;
  }
  return data;
}

export function formatarCabecalhoDia(
  dataISO: string,
  referencia: Date = new Date(),
): { rotulo: string; subtitulo: string | null } {
  const hoje = obterDataRelativaISO(0, referencia);
  const ontem = obterDataRelativaISO(-1, referencia);
  const data = criarDataCivilLocal(dataISO);
  if (!data) return { rotulo: dataISO, subtitulo: null };

  const mesmoAno = data.getFullYear() === referencia.getFullYear();
  const dataCurta = data.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    ...(mesmoAno ? {} : { year: 'numeric' }),
  });

  if (dataISO === hoje) {
    return { rotulo: 'Hoje', subtitulo: dataCurta };
  }
  if (dataISO === ontem) {
    return { rotulo: 'Ontem', subtitulo: dataCurta };
  }

  const diaSemana = data.toLocaleDateString('pt-BR', { weekday: 'long' });
  const capitalizado = diaSemana.charAt(0).toUpperCase() + diaSemana.slice(1);
  return { rotulo: capitalizado, subtitulo: dataCurta };
}

export function agruparTransacoesPorDia(
  registros: readonly Transacao[],
  referencia: Date = new Date(),
): GrupoDiaTransacoes[] {
  const mapa = new Map<string, Transacao[]>();
  for (const registro of registros) {
    const chave = registro.data;
    const lista = mapa.get(chave);
    if (lista) {
      lista.push(registro);
    } else {
      mapa.set(chave, [registro]);
    }
  }

  const grupos: GrupoDiaTransacoes[] = [];
  for (const [data, itens] of mapa.entries()) {
    const despesas = itens.filter((item) => item.tipo === 'despesa').map((item) => item.valor);
    const receitas = itens.filter((item) => item.tipo === 'receita').map((item) => item.valor);
    const totalDespesas = despesas.length ? somarValores(despesas) : 0;
    const totalReceitas = receitas.length ? somarValores(receitas) : 0;
    const totalLiquido = Number((totalReceitas - totalDespesas).toFixed(2));
    const { rotulo, subtitulo } = formatarCabecalhoDia(data, referencia);
    grupos.push({
      data,
      rotulo,
      subtitulo,
      registros: itens,
      totalDespesas,
      totalReceitas,
      totalLiquido,
    });
  }

  return grupos;
}
