export type IntervaloBackup = 0 | 1 | 7 | 30;

export interface AgendamentoBackup {
  intervaloDias: IntervaloBackup;
  proximaExecucao: number | null;
}

export interface EventoBackup {
  dataIso: string;
  origem: 'manual' | 'automatico' | 'download';
  estado: 'gravado' | 'sem_permissao' | 'sem_destino' | 'falha' | 'download_solicitado';
  nome?: string;
}

export const AGENDAMENTO_DESATIVADO: AgendamentoBackup = {
  intervaloDias: 0,
  proximaExecucao: null,
};

const MILISSEGUNDOS_POR_DIA = 86_400_000;

export function intervaloValido(valor: unknown): valor is IntervaloBackup {
  return valor === 0 || valor === 1 || valor === 7 || valor === 30;
}

export function agendarBackup(intervaloDias: IntervaloBackup, agora: number): AgendamentoBackup {
  if (intervaloDias === 0) return { ...AGENDAMENTO_DESATIVADO };
  return {
    intervaloDias,
    proximaExecucao: agora + intervaloDias * MILISSEGUNDOS_POR_DIA,
  };
}

/** Nunca considera um agendamento desativado ou inválido como vencido. */
export function backupPendente(agendamento: AgendamentoBackup, agora: number): boolean {
  return (
    agendamento.intervaloDias !== 0 &&
    agendamento.proximaExecucao !== null &&
    Number.isFinite(agendamento.proximaExecucao) &&
    agendamento.proximaExecucao <= agora
  );
}

export function validarAgendamento(valor: unknown): AgendamentoBackup {
  if (typeof valor !== 'object' || valor === null) return { ...AGENDAMENTO_DESATIVADO };
  const dados = valor as Partial<AgendamentoBackup>;
  if (
    !intervaloValido(dados.intervaloDias) ||
    dados.intervaloDias === 0 ||
    typeof dados.proximaExecucao !== 'number' ||
    !Number.isFinite(dados.proximaExecucao) ||
    dados.proximaExecucao < 0
  ) {
    return { ...AGENDAMENTO_DESATIVADO };
  }
  return { intervaloDias: dados.intervaloDias, proximaExecucao: dados.proximaExecucao };
}

export function eventoValido(valor: unknown): valor is EventoBackup {
  if (typeof valor !== 'object' || valor === null) return false;
  const evento = valor as Partial<EventoBackup>;
  return (
    typeof evento.dataIso === 'string' &&
    Number.isFinite(Date.parse(evento.dataIso)) &&
    (evento.origem === 'manual' ||
      evento.origem === 'automatico' ||
      evento.origem === 'download') &&
    (evento.estado === 'gravado' ||
      evento.estado === 'sem_permissao' ||
      evento.estado === 'sem_destino' ||
      evento.estado === 'falha' ||
      evento.estado === 'download_solicitado') &&
    (evento.nome === undefined || typeof evento.nome === 'string')
  );
}
