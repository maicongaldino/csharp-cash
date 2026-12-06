import { version } from '../../../package.json';
import metadados from './metadados-build.json';

interface MetadadosBuild {
  readonly commit: string | null;
  readonly execucao: string | null;
  readonly tentativa: string | null;
  readonly compiladoEm: string | null;
}

/** Versão oficial do aplicativo compilado, disponível também sem conexão. */
export const VERSAO_APLICACAO = version;

/** Identidade incorporada antes do build; não depende de rede nem do destino da publicação. */
export const METADADOS_BUILD: MetadadosBuild = metadados;

export const DATA_BUILD_APLICACAO = METADADOS_BUILD.compiladoEm
  ? new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(new Date(METADADOS_BUILD.compiladoEm))
  : null;
