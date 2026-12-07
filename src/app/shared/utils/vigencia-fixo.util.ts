import type { CondicoesGastoFixo, GastoFixo } from '../models/gasto-fixo.model';
import type { Transacao } from '../models/transacao.model';
import { obterDataLocalISO, obterAnoMesLocal } from './data.util';
import { competenciaValida } from './validacao-financeira.util';

/** Último vencimento civil da recorrência, ajustado aos meses curtos. */
export function vencimentoNaCompetencia(
  fixo: Pick<GastoFixo, 'diaVencimento'>,
  competencia: string,
): string {
  const [ano, mes] = competencia.split('-').map(Number);
  const ultimoDia = new Date(ano, mes, 0).getDate();
  return competencia + '-' + String(Math.min(ultimoDia, fixo.diaVencimento)).padStart(2, '0');
}

/** A última competência é inclusiva, mesmo após o vencimento. */
export function vigenteNaCompetencia(
  fixo: Pick<GastoFixo, 'vigenteAte' | 'vigenteDesde'>,
  competencia: string,
): boolean {
  return (
    (!fixo.vigenteDesde || competencia >= fixo.vigenteDesde) &&
    (!fixo.vigenteAte || competencia <= fixo.vigenteAte)
  );
}

/** Encerramento operacional não implica quitação das parcelas. */
export function recorrenciaEncerrada(
  fixo: Pick<GastoFixo, 'vigenteAte' | 'diaVencimento'>,
  hoje = obterDataLocalISO(),
): boolean {
  return !!fixo.vigenteAte && hoje > vencimentoNaCompetencia(fixo, fixo.vigenteAte);
}

/** Legados usam o mês que já identificava a parcela, sem presumir a data real do pagamento. */
export function competenciaDoPagamento(
  transacao: Pick<Transacao, 'origemFixoId' | 'competenciaFixo' | 'data'>,
): string | undefined {
  return transacao.origemFixoId
    ? (transacao.competenciaFixo ?? transacao.data.slice(0, 7))
    : undefined;
}

/** Resolve as condições que valiam na competência, inclusive as versões encerradas. */
export function fixoNaCompetencia(fixo: GastoFixo, competencia: string): GastoFixo | undefined {
  if (vigenteNaCompetencia(fixo, competencia)) return fixo;
  const anterior = fixo.historico?.find((versao) => vigenteNaCompetencia(versao, competencia));
  return anterior ? { ...anterior, id: fixo.id } : undefined;
}

/** Alterações nunca retroagem a meses encerrados nem reordenam versões já agendadas. */
export function prepararVersaoFixo(
  atual: GastoFixo,
  condicoes: CondicoesGastoFixo,
  competencia: string,
  mesAtual = obterAnoMesLocal(),
): { atualizado: GastoFixo; anterior?: CondicoesGastoFixo } {
  if (
    !competenciaValida(competencia) ||
    competencia < mesAtual ||
    (atual.vigenteDesde && competencia < atual.vigenteDesde) ||
    (condicoes.vigenteAte && condicoes.vigenteAte < competencia)
  ) {
    throw new Error('Escolha uma competência a partir do mês atual e da última versão.');
  }
  const atualizado: GastoFixo = {
    ...condicoes,
    id: atual.id,
    vigenteDesde: competencia,
    historico: atual.historico,
  };
  if (competencia === atual.vigenteDesde) return { atualizado };
  const [ano, mes] = competencia.split('-').map(Number);
  const mesAnterior = obterAnoMesLocal(new Date(ano, mes - 2, 1));
  const anterior: CondicoesGastoFixo = {
    descricao: atual.descricao,
    valor: atual.valor,
    diaVencimento: atual.diaVencimento,
    categoria: atual.categoria,
    metodoPagamento: atual.metodoPagamento,
    vigenteDesde: atual.vigenteDesde,
    vigenteAte: atual.vigenteAte && atual.vigenteAte < mesAnterior ? atual.vigenteAte : mesAnterior,
  };
  atualizado.historico = [...(atual.historico ?? []), anterior];
  return { atualizado, anterior };
}
