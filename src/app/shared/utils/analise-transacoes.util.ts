import { somarValores } from '../../core/repositories/conversao-monetaria';
import { Transacao } from '../models/transacao.model';

export interface FiltroTransacoes {
  mes: string | null;
  tipo: Transacao['tipo'] | null;
}

/** Aceita somente períodos e tipos suportados; parâmetros inválidos usam o padrão local. */
export function interpretarFiltroTransacoes(
  periodo: string | null,
  tipo: string | null,
  mesPadrao: string,
): FiltroTransacoes {
  return {
    mes:
      periodo === 'historico'
        ? null
        : periodo && /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)
          ? periodo
          : mesPadrao,
    tipo: tipo === 'despesa' || tipo === 'receita' ? tipo : null,
  };
}

export function filtrarTransacoes(
  transacoes: readonly Transacao[],
  filtro: FiltroTransacoes,
): Transacao[] {
  return transacoes.filter(
    (t) =>
      (!filtro.mes || t.data.startsWith(filtro.mes)) &&
      (!filtro.tipo || t.tipo === filtro.tipo),
  );
}

/** Compara meses completos registrados, sem projetar despesas futuras. */
export function compararDespesasMensais(
  transacoes: readonly Transacao[],
  mes: string,
): { anterior: number; percentual: number } | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return null;
  const [ano, numeroMes] = mes.split('-').map(Number);
  const anteriorMes =
    numeroMes === 1
      ? `${String(ano - 1).padStart(4, '0')}-12`
      : `${String(ano).padStart(4, '0')}-${String(numeroMes - 1).padStart(2, '0')}`;
  const total = (periodo: string) =>
    somarValores(
      filtrarTransacoes(transacoes, { mes: periodo, tipo: 'despesa' }).map((t) => t.valor),
    );
  const anterior = total(anteriorMes);
  if (anterior <= 0) return null;
  return {
    anterior,
    percentual: (somarValores([total(mes), -anterior]) / anterior) * 100,
  };
}

export function obterTransacoesRecentes(transacoes: readonly Transacao[]): Transacao[] {
  return [...transacoes].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 5);
}
