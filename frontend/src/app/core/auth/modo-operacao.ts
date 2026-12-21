import { InjectionToken } from '@angular/core';

export type ModoOperacao = 'local' | 'autenticado';

export const MODO_OPERACAO = new InjectionToken<ModoOperacao>('Modo de operação', {
  factory: () => 'local',
});

/**
 * Mantém o modo local-first publicado como padrão até autorização de homologação/produção.
 * Permite ativar o modo autenticado por metadado de ambiente ou parâmetro explícito em ensaio local.
 */
export function resolverModoOperacao(
  documento: Pick<Document, 'querySelector' | 'documentElement'> | undefined = typeof document ===
  'undefined'
    ? undefined
    : document,
  localizacao: Pick<Location, 'hostname' | 'search'> | undefined = typeof location === 'undefined'
    ? undefined
    : location,
): ModoOperacao {
  const meta = documento?.querySelector('meta[name="cash-modo"]')?.getAttribute('content')?.trim();
  if (meta === 'autenticado') return 'autenticado';
  if (documento?.documentElement?.dataset?.['cashModo'] === 'autenticado') return 'autenticado';

  const hostLocal = localizacao?.hostname === 'localhost' || localizacao?.hostname === '127.0.0.1';
  if (hostLocal && new URLSearchParams(localizacao.search).get('modo') === 'autenticado') {
    return 'autenticado';
  }
  return 'local';
}
