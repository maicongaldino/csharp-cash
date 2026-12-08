import { somarValores } from '../../core/repositories/conversao-monetaria';
import { Transacao } from '../models/transacao.model';

export interface FiltroTransacoes {
  mes: string | null;
  tipo: Transacao['tipo'] | null;
  categoria?: string | null;
  pagamento?: string | null;
  busca?: string;
  origem?: 'fixo' | 'avulso' | null;
  data?: string | null;
  agrupamento?: AgrupamentoTemporal;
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
  const busca = normalizarBusca(filtro.busca ?? '');
  return transacoes.filter(
    (t) =>
      (!filtro.mes || t.data.startsWith(filtro.mes)) &&
      (!filtro.tipo || t.tipo === filtro.tipo) &&
      (!filtro.categoria || t.categoria === filtro.categoria) &&
      (!filtro.pagamento || t.metodoPagamento === filtro.pagamento) &&
      (!filtro.data || chaveTemporal(t.data, filtro.agrupamento ?? 'dia') === filtro.data) &&
      (!filtro.origem || (filtro.origem === 'fixo' ? !!t.origemFixoId : !t.origemFixoId)) &&
      (!busca || normalizarBusca(t.descricao).includes(busca)),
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

function normalizarBusca(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export type AgrupamentoTemporal = 'dia' | 'semana' | 'mes';
export type ModoVisualizacao = 'lista' | 'graficos' | 'combinado';

export function interpretarModoVisualizacao(valor: string | null): ModoVisualizacao {
  return valor === 'lista' || valor === 'graficos' ? valor : 'combinado';
}

/** Datas civis: UTC é usado apenas para aritmética de calendário, sem conversão de fuso. */
export function chaveTemporal(data: string, agrupamento: AgrupamentoTemporal): string {
  if (agrupamento === 'dia') return data;
  if (agrupamento === 'mes') return data.slice(0, 7);
  const dia = new Date(data + 'T00:00:00Z');
  const deslocamento = (dia.getUTCDay() + 6) % 7;
  dia.setUTCDate(dia.getUTCDate() - deslocamento);
  return dia.toISOString().slice(0, 10);
}

export type DimensaoTransacoes = 'categoria' | 'pagamento' | 'data';

export interface GrupoTransacoes {
  chave: string;
  total: number;
  quantidade: number;
}

/** Cada dimensão ignora somente o próprio filtro; as outras permanecem aplicadas. */
export function agruparTransacoes(
  transacoes: readonly Transacao[],
  filtro: FiltroTransacoes,
  dimensao: DimensaoTransacoes,
): GrupoTransacoes[] {
  const grupos = new Map<string, number[]>();
  for (const t of filtrarTransacoes(transacoes, { ...filtro, [dimensao]: null })) {
    const chave =
      dimensao === 'pagamento'
        ? t.metodoPagamento
        : dimensao === 'data'
          ? chaveTemporal(t.data, filtro.agrupamento ?? 'dia')
          : t.categoria;
    const valores = grupos.get(chave) ?? [];
    valores.push(t.valor);
    grupos.set(chave, valores);
  }
  return Array.from(grupos, ([chave, valores]) => ({
    chave,
    total: somarValores(valores),
    quantidade: valores.length,
  })).sort((a, b) => (dimensao === 'data' ? a.chave.localeCompare(b.chave) : b.total - a.total));
}

/** Resolve a seleção sem depender da ordem anterior ou de um registro removido. */
export function resolverCartaoSelecionado<T extends { id: string }>(
  cartoes: readonly T[],
  id: string | null,
): T | undefined {
  return cartoes.find((cartao) => cartao.id === id) ?? cartoes[0];
}


export const REGISTROS_POR_PAGINA = 50;

/** Limita apenas a apresentação; a coleção filtrada permanece íntegra e ordenada. */
export function paginarRegistros<T>(registros: readonly T[], paginaSolicitada: number) {
  const total = registros.length;
  const paginas = Math.max(1, Math.ceil(total / REGISTROS_POR_PAGINA));
  const pagina = Math.min(paginas, Math.max(1, Math.trunc(paginaSolicitada) || 1));
  const deslocamento = (pagina - 1) * REGISTROS_POR_PAGINA;
  const fim = Math.min(total, deslocamento + REGISTROS_POR_PAGINA);
  return {
    total,
    paginas,
    pagina,
    inicio: total ? deslocamento + 1 : 0,
    fim,
    registros: registros.slice(deslocamento, fim),
  };
}
