import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { ADAPTADOR_SESSAO } from '../../core/auth/sessao.model';
import { AcessoFinanceiroRemotoService } from '../../core/http/acesso-financeiro-remoto.service';
import { ACESSO_FINANCEIRO } from '../../core/persistence/acesso-financeiro';
import { AdaptadorSessaoWebService } from './adaptador-sessao-web.service';

export function providePlataformaWeb(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: ADAPTADOR_SESSAO,
      useExisting: AdaptadorSessaoWebService,
    },
    {
      provide: ACESSO_FINANCEIRO,
      useExisting: AcessoFinanceiroRemotoService,
    },
  ]);
}
