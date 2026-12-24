import { InjectionToken } from '@angular/core';

export type EstadoSessao =
  'desconhecido' | 'restaurando' | 'autenticada' | 'nao_autenticada' | 'indisponivel';

export type CodigoErroAutenticacao =
  | 'credenciais_invalidas'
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
  ) {
    super(mensagem);
    this.name = 'ErroAutenticacao';
  }
}

export interface DadosSessao {
  readonly usuario: string;
}

export interface AdaptadorSessao {
  consultar(): Promise<DadosSessao | null>;
  entrar(email: string, senha: string): Promise<DadosSessao>;
  renovar(): Promise<boolean>;
  sair(todas: boolean): Promise<void>;
  solicitarExclusaoConta(): Promise<void>;
  confirmarExclusaoConta(codigo: string): Promise<void>;
}

export const ADAPTADOR_SESSAO = new InjectionToken<AdaptadorSessao>('Adaptador de sessão');
