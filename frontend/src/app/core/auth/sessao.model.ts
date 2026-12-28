import { InjectionToken } from '@angular/core';

export type EstadoSessao =
  'desconhecido' | 'restaurando' | 'autenticada' | 'nao_autenticada' | 'indisponivel';

export type CodigoErroAutenticacao =
  | 'credenciais_invalidas'
  | 'captcha_obrigatorio'
  | 'captcha_invalido'
  | 'validacao'
  | 'nao_autenticado'
  | 'antiforgery'
  | 'codigo_invalido'
  | 'limite_excedido'
  | 'indisponivel'
  | 'offline';

export class ErroAutenticacao extends Error {
  constructor(
    readonly codigo: CodigoErroAutenticacao,
    mensagem: string,
    readonly captchaObrigatorio = false,
  ) {
    super(mensagem);
    this.name = 'ErroAutenticacao';
  }
}

export interface DadosSessao {
  readonly usuario: string;
  readonly nome?: string | null;
  readonly fotoUrl?: string | null;
}

export interface PerfilSessao {
  readonly nome: string | null;
  readonly fotoUrl: string | null;
}

export interface OpcoesAtualizarPerfil {
  readonly removerFoto?: boolean;
  readonly fotoUrl?: string | null;
}

export interface ConfiguracaoAutenticacao {
  readonly googleHabilitado: boolean;
  readonly turnstileSiteKey: string | null;
}

export interface AdaptadorSessao {
  consultar(): Promise<DadosSessao | null>;
  consultarConfiguracao?(): Promise<ConfiguracaoAutenticacao>;
  entrar(email: string, senha: string, captchaToken?: string | null): Promise<DadosSessao>;
  atualizarNome?(nome: string | null): Promise<string | null>;
  atualizarPerfil?(nome: string | null, opcoes?: OpcoesAtualizarPerfil): Promise<PerfilSessao>;
  renovar(): Promise<boolean>;
  sair(todas: boolean): Promise<void>;
  solicitarExclusaoConta(): Promise<void>;
  confirmarExclusaoConta(codigo: string): Promise<void>;
}

export const ADAPTADOR_SESSAO = new InjectionToken<AdaptadorSessao>('Adaptador de sessão');
