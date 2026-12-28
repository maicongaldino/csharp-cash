import { Injectable, InjectionToken, inject } from '@angular/core';
import type { SessaoRespostaDto } from './contratos-api';

export type TipoErroHttp =
  | 'offline'
  | 'nao_autenticado'
  | 'proibido'
  | 'conflito'
  | 'versao_divergente'
  | 'validacao'
  | 'indisponivel'
  | 'desconhecido';

export class ErroHttpApi extends Error {
  constructor(
    readonly status: number,
    readonly tipo: TipoErroHttp,
    mensagem: string,
    readonly detalhes: Readonly<Record<string, unknown>> | null = null,
  ) {
    super(mensagem);
    this.name = 'ErroHttpApi';
  }
}

export interface RespostaHttp<T> {
  readonly status: number;
  readonly dados: T | null;
  readonly etag: string | null;
}

export interface OpcoesRequisicaoHttp {
  readonly metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly corpo?: unknown;
  readonly ifNoneMatch?: string | null;
  readonly exigeAntiforgery?: boolean;
  readonly preLogin?: boolean;
  readonly aceitarNaoModificado?: boolean;
}

export type FetchHttpFn = (input: string, init?: RequestInit) => Promise<Response>;

export const FETCH_HTTP = new InjectionToken<FetchHttpFn>('Fetch HTTP', {
  factory: () => (input, init) => globalThis.fetch(input, init),
});

export function lerCookiePorNome(cookieBruto: string, nome: string): string | null {
  for (const parte of cookieBruto.split(';')) {
    const [chave, ...resto] = parte.trim().split('=');
    if (chave === nome) {
      const valor = resto.join('=');
      return valor ? decodeURIComponent(valor) : null;
    }
  }
  return null;
}

function exigirCaminhoRelativo(caminho: string): void {
  if (!caminho.startsWith('/') || caminho.startsWith('//') || caminho.includes('access_token=')) {
    throw new ErroHttpApi(0, 'validacao', 'Endereço da requisição inválido.');
  }
}

@Injectable({ providedIn: 'root' })
export class ClienteHttpWebService {
  private readonly fetchHttp = inject(FETCH_HTTP);
  private tokenAntiforgery: string | null = null;

  definirAntiforgery(token: string | null): void {
    this.tokenAntiforgery = token && token.trim() ? token : null;
  }

  limparAntiforgery(): void {
    this.tokenAntiforgery = null;
  }

  async obterAntiforgeryPreLogin(): Promise<string> {
    await this.executarFetch('/auth/csrf', { method: 'GET' });
    const doCookie =
      typeof document === 'undefined' ? null : lerCookiePorNome(document.cookie, 'XSRF-TOKEN');
    if (doCookie) {
      this.tokenAntiforgery = doCookie;
    }
    return this.tokenAntiforgery ?? '';
  }

  async requisitar<T = void>(
    caminho: string,
    opcoes: OpcoesRequisicaoHttp = {},
  ): Promise<RespostaHttp<T>> {
    exigirCaminhoRelativo(caminho);
    const metodo = opcoes.metodo ?? 'GET';
    const mutavel = metodo !== 'GET';
    const precisaCsrf = opcoes.exigeAntiforgery ?? mutavel;

    if (precisaCsrf && !this.tokenAntiforgery) {
      await this.atualizarTokenAntiforgery(Boolean(opcoes.preLogin));
    }

    const resposta = await this.enviar(caminho, metodo, opcoes);

    if (resposta.status === 403 && precisaCsrf) {
      await this.atualizarTokenAntiforgery(Boolean(opcoes.preLogin));
      const repetida = await this.enviar(caminho, metodo, opcoes);
      return this.processarResposta<T>(repetida, Boolean(opcoes.aceitarNaoModificado));
    }

    return this.processarResposta<T>(resposta, Boolean(opcoes.aceitarNaoModificado));
  }

  private async atualizarTokenAntiforgery(preLogin: boolean): Promise<void> {
    if (preLogin) {
      await this.obterAntiforgeryPreLogin();
      return;
    }
    const resposta = await this.executarFetch('/api/sessao/', { method: 'GET' });
    if (resposta.status === 200) {
      const sessao = (await resposta.json().catch(() => null)) as SessaoRespostaDto | null;
      if (sessao?.antiforgery) {
        this.definirAntiforgery(sessao.antiforgery);
        return;
      }
    }
    if (resposta.status === 401) {
      this.limparAntiforgery();
      throw new ErroHttpApi(
        401,
        'nao_autenticado',
        'Sua sessão expirou. Entre novamente para continuar.',
      );
    }
    await this.obterAntiforgeryPreLogin();
  }

  private async enviar(
    caminho: string,
    metodo: string,
    opcoes: OpcoesRequisicaoHttp,
  ): Promise<Response> {
    const cabecalhos = new Headers({
      Accept: 'application/json',
    });
    if (opcoes.ifNoneMatch) {
      cabecalhos.set('If-None-Match', opcoes.ifNoneMatch);
    }
    if (opcoes.corpo !== undefined) {
      cabecalhos.set('Content-Type', 'application/json');
    }
    const precisaCsrf = opcoes.exigeAntiforgery ?? metodo !== 'GET';
    if (precisaCsrf) {
      const token =
        this.tokenAntiforgery ??
        (typeof document === 'undefined' ? null : lerCookiePorNome(document.cookie, 'XSRF-TOKEN'));
      if (token) cabecalhos.set('X-XSRF-TOKEN', token);
    }
    return this.executarFetch(caminho, {
      method: metodo,
      headers: cabecalhos,
      body: opcoes.corpo === undefined ? undefined : JSON.stringify(opcoes.corpo),
    });
  }

  private async executarFetch(caminho: string, init: RequestInit): Promise<Response> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ErroHttpApi(
        0,
        'offline',
        'Você está sem conexão com a internet. Verifique a rede e tente novamente.',
      );
    }
    try {
      return await this.fetchHttp(caminho, {
        ...init,
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
      });
    } catch {
      throw new ErroHttpApi(
        0,
        'indisponivel',
        'Não foi possível conectar ao servidor. Tente novamente em instantes.',
      );
    }
  }

  private async processarResposta<T>(
    resposta: Response,
    aceitarNaoModificado: boolean,
  ): Promise<RespostaHttp<T>> {
    const etag = resposta.headers.get('etag');

    if (resposta.status === 304 && aceitarNaoModificado) {
      return { status: 304, dados: null, etag };
    }

    if (resposta.status === 204) {
      return { status: 204, dados: null, etag };
    }

    if (resposta.ok) {
      const texto = await resposta.text();
      const dados = texto ? (JSON.parse(texto) as T) : null;
      return { status: resposta.status, dados, etag };
    }

    const problema = (await resposta.json().catch(() => null)) as
      | ({
          title?: string;
          detail?: string;
        } & Record<string, unknown>)
      | null;

    if (resposta.status === 401) {
      throw new ErroHttpApi(
        401,
        'nao_autenticado',
        'Sua sessão não é válida ou expirou. Entre novamente para continuar.',
        problema,
      );
    }
    if (resposta.status === 403) {
      throw new ErroHttpApi(
        403,
        'proibido',
        'Não foi possível validar a segurança da solicitação. Tente novamente.',
        problema,
      );
    }
    if (resposta.status === 409) {
      throw new ErroHttpApi(
        409,
        'conflito',
        problema?.detail ?? 'Esta operação entrou em conflito com os dados atuais.',
        problema,
      );
    }
    if (resposta.status === 412) {
      throw new ErroHttpApi(
        412,
        'versao_divergente',
        'Este registro foi alterado em outro dispositivo. Os dados foram atualizados.',
        problema,
      );
    }
    if (resposta.status === 422 || resposta.status === 400) {
      throw new ErroHttpApi(
        resposta.status,
        'validacao',
        problema?.detail ?? problema?.title ?? 'Revise os dados informados e tente novamente.',
        problema,
      );
    }
    if (resposta.status >= 500) {
      throw new ErroHttpApi(
        resposta.status,
        'indisponivel',
        'O servidor está temporariamente indisponível. Tente novamente em instantes.',
      );
    }

    throw new ErroHttpApi(
      resposta.status,
      'desconhecido',
      'Não foi possível concluir a operação. Tente novamente.',
    );
  }
}
