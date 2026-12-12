export interface EventoBackup {
  dataIso: string;
  origem: 'manual' | 'automatico' | 'download';
  estado: 'gravado' | 'sem_permissao' | 'sem_destino' | 'falha' | 'download_solicitado';
  nome?: string;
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
