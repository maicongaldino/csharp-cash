import { GastoFixo } from '../models/gasto-fixo.model';
import type { Transacao } from '../models/transacao.model';
import { obterDataLocalISO } from './data.util';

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
