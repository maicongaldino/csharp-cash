import { TipoBotaoEnum } from './enums.model';

export type TipoBotao = 'primario' | 'secundario' | 'perigo' | 'texto' | TipoBotaoEnum;

export interface ConfigBotao {
  tipo?: TipoBotao;
  desabilitado?: boolean;
  carregando?: boolean;
}
