import type { AppData } from '../../shared/models/app-data.model';
import { competenciaDoPagamento, fixoNaCompetencia } from '../../shared/utils/vigencia-fixo.util';
import { obterAnoMesLocal } from '../../shared/utils/data.util';
import { calcularProjecaoObjetivo } from '../../shared/utils/objetivo-financeiro.util';
import { paraCentavos } from '../../shared/utils/monetario.util';
import { compararJanelasDespesas } from '../../shared/utils/inteligencia-financeira.util';

export interface InsightFinanceiro {
  id: string;
  tipo: 'atencao' | 'info' | 'sucesso';
  titulo: string;
  descricao: string;
  rota: 'fixos' | 'transacoes' | 'planejamento';
  acao: string;
  parametros?: { periodo: string; tipo: 'despesa'; categoria?: string };
}

const LIMIAR_VARIACAO_PERCENTUAL = 15;
const LIMIAR_VARIACAO_CENTAVOS = 5000;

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
  const {
    objetivoFinanceiro,
    dinheiroGuardadoAtual,
    nomeObjetivoFinanceiro,
    rendaMensal,
    metaEconomiaPorcentagem,
  } = dados.config;
  const projecao = calcularProjecaoObjetivo(
    rendaMensal,
    objetivoFinanceiro,
    dinheiroGuardadoAtual,
    metaEconomiaPorcentagem,
  );
  const nome = nomeObjetivoFinanceiro || 'seu objetivo';
  if (objetivoFinanceiro > 0) {
    const alvo = paraCentavos(objetivoFinanceiro);
    const guardado = paraCentavos(dinheiroGuardadoAtual);
    if (alvo > 0 && guardado >= alvo) {
      resultado.push({
        id: 'objetivo-alcancado:' + alvo,
        tipo: 'sucesso',
        titulo: nomeObjetivoFinanceiro ? 'Você alcançou: ' + nome : 'Você alcançou seu objetivo!',
        descricao:
          'O valor guardado registrado chegou à meta de ' + moeda.format(objetivoFinanceiro) + '.',
        rota: 'planejamento',
        acao: 'Acompanhar objetivo',
      });
    } else if (alvo > 0 && guardado / alvo >= 0.75) {
      resultado.push({
        id: 'objetivo-proximo:' + alvo,
        tipo: 'info',
        titulo: nomeObjetivoFinanceiro ? nome + ' está mais perto' : 'Seu objetivo está mais perto',
        descricao:
          'Faltam ' +
          moeda.format(projecao.restante) +
          ' para alcançar o valor planejado.' +
          (projecao.meses !== null
            ? ` Com o aporte planejado, a previsão é de ${projecao.meses} ${projecao.meses === 1 ? 'mês' : 'meses'}.`
            : ''),
        rota: 'planejamento',
        acao: 'Acompanhar objetivo',
      });
    }
  }
  const comparacao = compararJanelasDespesas(dados.transacoes, mes, hoje);
  if (
    comparacao &&
    comparacao.percentual !== null &&
    Math.abs(comparacao.percentual) >= LIMIAR_VARIACAO_PERCENTUAL &&
    Math.abs(paraCentavos(comparacao.totalAtual) - paraCentavos(comparacao.totalAnterior)) >=
      LIMIAR_VARIACAO_CENTAVOS
  ) {
    const reduziu = comparacao.percentual < 0;
    resultado.push({
      id: 'despesas:' + mes + ':' + (reduziu ? 'reducao' : 'aumento'),
      tipo: reduziu ? 'sucesso' : 'info',
      titulo: reduziu ? 'Seus gastos registrados diminuíram' : 'Seus gastos registrados aumentaram',
      descricao:
        Math.round(Math.abs(comparacao.percentual)) +
        '% ' +
        (reduziu ? 'a menos' : 'a mais') +
        ' nos primeiros ' +
        comparacao.dias +
        ' dias, em relação ao mês anterior.',
      rota: 'transacoes',
      acao: 'Consultar transações',
      parametros: { periodo: mes, tipo: 'despesa' },
    });
  }
  const categoria = comparacao?.categorias.find(
    (c) =>
      c.diferenca >= LIMIAR_VARIACAO_CENTAVOS / 100 &&
      c.percentual !== null &&
      c.percentual >= LIMIAR_VARIACAO_PERCENTUAL,
  );
  if (categoria) {
    resultado.push({
      id: 'categoria:' + mes + ':' + categoria.categoria,
      tipo: 'info',
      titulo: categoria.categoria + ' merece atenção',
      descricao:
        'Seus gastos registrados nessa categoria passaram de ' +
        moeda.format(categoria.anterior) +
        ' para ' +
        moeda.format(categoria.atual) +
        ' na comparação dos primeiros ' +
        comparacao?.dias +
        ' dias de cada mês.',
      rota: 'transacoes',
      acao: 'Consultar categoria',
      parametros: { periodo: mes, tipo: 'despesa', categoria: categoria.categoria },
    });
  }
  return resultado.slice(0, 3);
}
