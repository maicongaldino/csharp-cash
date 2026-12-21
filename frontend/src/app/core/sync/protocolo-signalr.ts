import type { AvisoTempoRealDto } from '../http/contratos-api';

export const SEPARADOR_QUADRO_SIGNALR = '\u001e';
export const QUADRO_HANDSHAKE_SIGNALR =
  '{"protocol":"json","version":1}' + SEPARADOR_QUADRO_SIGNALR;
export const QUADRO_PING_SIGNALR = '{"type":6}' + SEPARADOR_QUADRO_SIGNALR;

export type EventoProtocoloSignalR =
  | { readonly tipo: 'handshake_ok' }
  | { readonly tipo: 'handshake_erro'; readonly erro: string }
  | { readonly tipo: 'ping' }
  | { readonly tipo: 'conta_alterada'; readonly aviso: AvisoTempoRealDto }
  | { readonly tipo: 'encerrado'; readonly erro?: string }
  | { readonly tipo: 'ignorado' };

function ehAvisoValido(valor: unknown): valor is AvisoTempoRealDto {
  if (!valor || typeof valor !== 'object') return false;
  const candidato = valor as Record<string, unknown>;
  return (
    typeof candidato['nome'] === 'string' &&
    typeof candidato['versao'] === 'number' &&
    typeof candidato['id'] === 'string' &&
    typeof candidato['geracao'] === 'string' &&
    typeof candidato['revisao'] === 'number' &&
    Number.isFinite(candidato['revisao'])
  );
}

export function decodificarQuadrosSignalR(
  bruto: string,
  aguardandoHandshake: boolean,
): EventoProtocoloSignalR[] {
  const partes = bruto.split(SEPARADOR_QUADRO_SIGNALR).filter((parte) => parte.length > 0);
  const eventos: EventoProtocoloSignalR[] = [];
  let pendenteHandshake = aguardandoHandshake;

  for (const parte of partes) {
    let objeto: Record<string, unknown>;
    try {
      objeto = JSON.parse(parte) as Record<string, unknown>;
    } catch {
      continue;
    }

    if (pendenteHandshake) {
      pendenteHandshake = false;
      if (typeof objeto['error'] === 'string' && objeto['error']) {
        eventos.push({ tipo: 'handshake_erro', erro: objeto['error'] });
      } else {
        eventos.push({ tipo: 'handshake_ok' });
      }
      continue;
    }

    const tipo = objeto['type'];
    if (tipo === 6) {
      eventos.push({ tipo: 'ping' });
      continue;
    }
    if (tipo === 7) {
      eventos.push({
        tipo: 'encerrado',
        erro: typeof objeto['error'] === 'string' ? objeto['error'] : undefined,
      });
      continue;
    }
    if (
      tipo === 1 &&
      objeto['target'] === 'ContaAlterada' &&
      Array.isArray(objeto['arguments']) &&
      ehAvisoValido(objeto['arguments'][0])
    ) {
      eventos.push({ tipo: 'conta_alterada', aviso: objeto['arguments'][0] });
      continue;
    }
    eventos.push({ tipo: 'ignorado' });
  }

  return eventos;
}
