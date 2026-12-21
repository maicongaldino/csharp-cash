import { inject, type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import {
  MODO_OPERACAO,
  resolverModoOperacao,
  type ModoOperacao,
} from '../../core/auth/modo-operacao';
import { ADAPTADOR_SESSAO } from '../../core/auth/sessao.model';
import { AcessoFinanceiroRemotoService } from '../../core/http/acesso-financeiro-remoto.service';
import { ACESSO_FINANCEIRO } from '../../core/persistence/acesso-financeiro';
import { SqliteService } from '../../core/persistence/sqlite/sqlite.service';
import { AdaptadorSessaoWebService } from './adaptador-sessao-web.service';

export function providePlataformaWeb(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: MODO_OPERACAO,
      useFactory: () => resolverModoOperacao(),
    },
    {
      provide: ADAPTADOR_SESSAO,
      useExisting: AdaptadorSessaoWebService,
    },
    {
      provide: ACESSO_FINANCEIRO,
      useFactory: (modo: ModoOperacao) =>
        modo === 'autenticado' ? inject(AcessoFinanceiroRemotoService) : inject(SqliteService),
      deps: [MODO_OPERACAO],
    },
  ]);
}
