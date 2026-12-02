import type { AppData } from '../../shared/models/app-data.model';
import { obterAnoMesLocal, obterDataLocalISO } from '../../shared/utils/data.util';
import { paraCentavos } from '../repositories/conversao-monetaria';

export interface InsightFinanceiro {
  id: string;
  tipo: 'atencao' | 'info' | 'sucesso';
  titulo: string;
  descricao: string;
  rota: 'fixos' | 'transacoes' | 'planejamento';
  acao: string;
}

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Analisa somente dados registrados; não estima saldo bancário ou fatura. */
export function calcularInsights(dados: AppData, hoje: Date): InsightFinanceiro[] {
  const resultado: InsightFinanceiro[] = [];
  const mes = obterAnoMesLocal(hoje);
  const dia = obterDataLocalISO(hoje);
  const pagos = new Set(
    dados.transacoes
      .filter((t) => t.data.startsWith(mes) && t.origemFixoId)
      .map((t) => t.origemFixoId),
  );
  const limite = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 6);
  const fim = obterDataLocalISO(limite);
  const ultimoDia = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
  const pendentes = dados.fixos.filter((fixo) => {
    if (pagos.has(fixo.id) || (fixo.vigenteAte && fixo.vigenteAte < mes)) return false;
    const vencimento = mes + '-' + String(Math.min(fixo.diaVencimento, ultimoDia)).padStart(2, '0');
    return vencimento <= fim;
  });
  if (pendentes.length) {
    resultado.push({
      id: 'fixos:' + mes,
      tipo: 'atencao',
      titulo: pendentes.length === 1 ? 'Uma conta merece sua atenção' : 'Contas para acompanhar',
      descricao: pendentes.length + ' pagamento(s) com vencimento até ' + limite.toLocaleDateString('pt-BR') + ' ainda não registrado(s) neste mês.',
      rota: 'fixos',
      acao: 'Consultar gastos fixos',
    });
  }
  const { objetivoFinanceiro, dinheiroGuardadoAtual } = dados.config;
  if (objetivoFinanceiro > 0) {
    const alvo = paraCentavos(objetivoFinanceiro);
    const guardado = paraCentavos(dinheiroGuardadoAtual);
    if (alvo > 0 && guardado >= alvo) {
      resultado.push({
        id: 'objetivo-alcancado',
        tipo: 'sucesso',
        titulo: 'Você alcançou seu objetivo!',
        descricao: 'O valor guardado registrado chegou à meta de ' + moeda.format(objetivoFinanceiro) + '.',
        rota: 'planejamento',
        acao: 'Acompanhar objetivo',
      });
    } else if (alvo > 0 && guardado / alvo >= 0.75) {
      resultado.push({
        id: 'objetivo-proximo',
        tipo: 'info',
        titulo: 'Seu objetivo está mais perto',
        descricao: 'Faltam ' + moeda.format((alvo - guardado) / 100) + ' para alcançar o valor planejado.',
        rota: 'planejamento',
        acao: 'Acompanhar objetivo',
      });
    }
  }
  const anteriores = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
  const mesAnterior = obterAnoMesLocal(anteriores);
  const diasAnterior = new Date(hoje.getFullYear(), hoje.getMonth(), 0).getDate();
  const diasComparaveis = Math.min(hoje.getDate(), diasAnterior);
  const corte = String(diasComparaveis).padStart(2, '0');
  const somar = (periodo: string) =>
    dados.transacoes.reduce((total, t) => {
      if (t.tipo !== 'despesa' || !t.data.startsWith(periodo) || t.data > periodo + '-' + corte) {
        return total;
      }
      return total + BigInt(paraCentavos(t.valor));
    }, 0n);
  const anterior = somar(mesAnterior);
  const atual = somar(mes);
  if (anterior > 0n && atual > 0n && atual * 100n >= anterior * 115n && dia.startsWith(mes)) {
    const percentual = ((atual - anterior) * 100n + anterior / 2n) / anterior;
    resultado.push({
      id: 'despesas:' + mes,
      tipo: 'info',
      titulo: 'Seus gastos registrados aumentaram',
      descricao: percentual.toString() + '% a mais nos primeiros ' + diasComparaveis + ' dias, em relação ao mês anterior.',
      rota: 'transacoes',
      acao: 'Consultar transações',
    });
  }
  return resultado.slice(0, 3);
}
