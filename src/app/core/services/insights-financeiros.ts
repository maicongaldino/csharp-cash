import type { AppData } from '../../shared/models/app-data.model';
import { competenciaDoPagamento, fixoNaCompetencia } from '../../shared/utils/vigencia-fixo.util';
import { obterAnoMesLocal } from '../../shared/utils/data.util';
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
  const limite = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 6);
  const pagamentos = new Set(
    dados.transacoes
      .filter((t) => t.origemFixoId)
      .map((t) => t.origemFixoId + ':' + competenciaDoPagamento(t)),
  );
  const meses = [...new Set([mes, obterAnoMesLocal(limite)])];
  const pendentes: string[] = [];
  for (const periodo of meses) {
    const [ano, numeroMes] = periodo.split('-').map(Number);
    const ultimoDia = new Date(ano, numeroMes, 0).getDate();
    for (const fixo of dados.fixos) {
      const chave = fixo.id + ':' + periodo;
      const versao = fixoNaCompetencia(fixo, periodo);
      if (pagamentos.has(chave) || !versao) continue;
      const vencimento = new Date(ano, numeroMes - 1, Math.min(versao.diaVencimento, ultimoDia));
      if (vencimento <= limite) pendentes.push(chave);
    }
  }
  if (pendentes.length) {
    const quantidade = pendentes.length;
    resultado.push({
      id: 'fixos:' + pendentes.sort().join('|'),
      tipo: 'atencao',
      titulo: quantidade === 1 ? 'Uma conta merece sua atenção' : 'Contas para acompanhar',
      descricao:
        quantidade === 1
          ? 'Um pagamento previsto até ' +
            limite.toLocaleDateString('pt-BR') +
            ' ainda não foi registrado.'
          : quantidade +
            ' pagamentos previstos até ' +
            limite.toLocaleDateString('pt-BR') +
            ' ainda não foram registrados.',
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
        id: 'objetivo-alcancado:' + alvo,
        tipo: 'sucesso',
        titulo: 'Você alcançou seu objetivo!',
        descricao:
          'O valor guardado registrado chegou à meta de ' + moeda.format(objetivoFinanceiro) + '.',
        rota: 'planejamento',
        acao: 'Acompanhar objetivo',
      });
    } else if (alvo > 0 && guardado / alvo >= 0.75) {
      resultado.push({
        id: 'objetivo-proximo:' + alvo,
        tipo: 'info',
        titulo: 'Seu objetivo está mais perto',
        descricao:
          'Faltam ' + moeda.format((alvo - guardado) / 100) + ' para alcançar o valor planejado.',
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
  if (anterior > 0n && atual > 0n && atual * 100n >= anterior * 115n) {
    const percentual = ((atual - anterior) * 100n + anterior / 2n) / anterior;
    resultado.push({
      id: 'despesas:' + mes,
      tipo: 'info',
      titulo: 'Seus gastos registrados aumentaram',
      descricao:
        percentual.toString() +
        '% a mais nos primeiros ' +
        diasComparaveis +
        ' dias, em relação ao mês anterior.',
      rota: 'transacoes',
      acao: 'Consultar transações',
    });
  }
  return resultado.slice(0, 3);
}
