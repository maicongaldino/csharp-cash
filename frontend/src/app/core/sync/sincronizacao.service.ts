import { Injectable, InjectionToken, NgZone, OnDestroy, inject, signal } from '@angular/core';
import type { AppData } from '../../shared/models/app-data.model';
import { MODO_OPERACAO } from '../auth/modo-operacao';
import { SessaoService } from '../auth/sessao.service';
import { AcessoFinanceiroRemotoService } from '../http/acesso-financeiro-remoto.service';
import type { AvisoTempoRealDto } from '../http/contratos-api';
import {
  QUADRO_HANDSHAKE_SIGNALR,
  QUADRO_PING_SIGNALR,
  decodificarQuadrosSignalR,
} from './protocolo-signalr';

export type EstadoSincronizacao =
  | 'inativo'
  | 'conectando'
  | 'conectado'
  | 'reconectando'
  | 'offline';

export interface SocketTempoReal {
  readonly readyState: number;
  onopen: ((evento: Event) => void) | null;
  onmessage: ((evento: MessageEvent<string>) => void) | null;
  onerror: ((evento: Event) => void) | null;
  onclose: ((evento: CloseEvent) => void) | null;
  send(dados: string): void;
  close(codigo?: number, motivo?: string): void;
}

export type FabricaWebSocketFn = (url: string) => SocketTempoReal;

export const FABRICA_WEBSOCKET = new InjectionToken<FabricaWebSocketFn>('Fábrica WebSocket', {
  factory: () => (url: string) => new WebSocket(url) as unknown as SocketTempoReal,
});

const INTERVALO_RECONCILIACAO_MS = 60_000;
const JITTER_MAXIMO_MS = 10_000;
const ATRASO_AGRUPAMENTO_AVISOS_MS = 150;
const RETRY_BASE_MS = 1_000;
const RETRY_MAXIMO_MS = 30_000;

export function resolverUrlHubMesmaOrigem(
  localizacao: Pick<Location, 'protocol' | 'host'>,
): string {
  const protocolo = localizacao.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocolo}//${localizacao.host}/hub/avisos`;
}

@Injectable({ providedIn: 'root' })
export class SincronizacaoService implements OnDestroy {
  private readonly modo = inject(MODO_OPERACAO);
  private readonly sessao = inject(SessaoService);
  private readonly acesso = inject(AcessoFinanceiroRemotoService);
  private readonly fabricaSocket = inject(FABRICA_WEBSOCKET);
  private readonly zona = inject(NgZone);

  private readonly _estado = signal<EstadoSincronizacao>('inativo');
  private readonly _ultimaSincronizacao = signal<string | null>(null);

  private socket?: SocketTempoReal;
  private aguardandoHandshake = false;
  private ativo = false;
  private geracaoAtiva = 0;
  private tentativasReconexao = 0;
  private timerReconexao?: ReturnType<typeof setTimeout>;
  private timerDebounce?: ReturnType<typeof setTimeout>;
  private timerPeriodico?: ReturnType<typeof setTimeout>;
  private reconciliando = false;
  private pendenteReconciliacao: { forcar: boolean } | null = null;
  private aoAplicarDados?: (dados: AppData, trocaGeracao: boolean) => void;

  private readonly aoOnline = () => {
    if (!this.ativo) return;
    this.zona.run(() => {
      this.abrirConexao();
      this.agendarReconciliacao(false, 0);
    });
  };

  private readonly aoOffline = () => {
    if (!this.ativo) return;
    this.zona.run(() => {
      this.fecharSocketAtual();
      this._estado.set('offline');
    });
  };

  private readonly aoAlterarVisibilidade = () => {
    if (!this.ativo || document.visibilityState !== 'visible') return;
    this.zona.run(() => {
      if (this._estado() !== 'conectado' && navigator.onLine !== false) {
        this.abrirConexao();
      }
      this.agendarReconciliacao(false, 0);
    });
  };

  readonly estado = this._estado.asReadonly();
  readonly ultimaSincronizacao = this._ultimaSincronizacao.asReadonly();

  conectar(aoAplicarDados: (dados: AppData, trocaGeracao: boolean) => void): void {
    if (this.modo !== 'autenticado' || !this.sessao.autenticada()) return;
    this.desconectar();

    this.ativo = true;
    this.geracaoAtiva = this.sessao.geracaoSessao();
    this.aoAplicarDados = aoAplicarDados;
    this.tentativasReconexao = 0;

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.aoOnline);
      window.addEventListener('offline', this.aoOffline);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.aoAlterarVisibilidade);
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this._estado.set('offline');
      return;
    }

    this.abrirConexao();
    this.agendarVerificacaoPeriodica();
  }

  desconectar(): void {
    this.ativo = false;
    this.aoAplicarDados = undefined;
    this.pendenteReconciliacao = null;
    this.limparTimers();
    this.fecharSocketAtual();
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.aoOnline);
      window.removeEventListener('offline', this.aoOffline);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.aoAlterarVisibilidade);
    }
    this._estado.set('inativo');
  }

  tratarAviso(aviso: AvisoTempoRealDto): void {
    if (!this.ativo || this.geracaoAtiva !== this.sessao.geracaoSessao()) return;

    const geracaoAtual = this.acesso.geracaoConta();
    const revisaoAtual = this.acesso.revisaoConta();
    const trocaGeracao = geracaoAtual !== null && aviso.geracao !== geracaoAtual;

    if (!trocaGeracao && aviso.revisao <= revisaoAtual) {
      return;
    }

    this.agendarReconciliacao(trocaGeracao, ATRASO_AGRUPAMENTO_AVISOS_MS);
  }

  async reconciliarAgora(forcar = false): Promise<void> {
    if (!this.ativo || !this.sessao.autenticada()) return;
    const geracaoSessao = this.geracaoAtiva;
    if (geracaoSessao !== this.sessao.geracaoSessao()) return;

    if (this.reconciliando) {
      this.pendenteReconciliacao = {
        forcar: forcar || Boolean(this.pendenteReconciliacao?.forcar),
      };
      return;
    }

    this.reconciliando = true;
    const geracaoContaAnterior = this.acesso.geracaoConta();
    try {
      const dados = await this.acesso.carregar({ forcar });
      if (!this.ativo || geracaoSessao !== this.sessao.geracaoSessao()) return;
      const trocaGeracao =
        geracaoContaAnterior !== null && this.acesso.geracaoConta() !== geracaoContaAnterior;
      this.aoAplicarDados?.(dados, trocaGeracao);
      this._ultimaSincronizacao.set(new Date().toISOString());
    } catch {
      // Erros 401 já encerram a sessão em AcessoFinanceiroRemotoService; indisponibilidade preserva dados em tela.
    } finally {
      this.reconciliando = false;
      const pendente = this.pendenteReconciliacao;
      this.pendenteReconciliacao = null;
      if (pendente && this.ativo && geracaoSessao === this.sessao.geracaoSessao()) {
        void this.reconciliarAgora(pendente.forcar);
      }
    }
  }

  ngOnDestroy(): void {
    this.desconectar();
  }

  private abrirConexao(): void {
    if (!this.ativo || !this.sessao.autenticada()) return;
    if (typeof location === 'undefined') return;

    this.fecharSocketAtual();
    const reconexao = this.tentativasReconexao > 0;
    this._estado.set(reconexao ? 'reconectando' : 'conectando');

    let socket: SocketTempoReal;
    try {
      socket = this.fabricaSocket(resolverUrlHubMesmaOrigem(location));
    } catch {
      this.agendarReconexao();
      return;
    }

    this.socket = socket;
    this.aguardandoHandshake = true;

    socket.onopen = () => {
      if (this.socket !== socket || !this.ativo) return;
      try {
        socket.send(QUADRO_HANDSHAKE_SIGNALR);
      } catch {
        this.fecharSocketAtual();
        this.agendarReconexao();
      }
    };

    socket.onmessage = (evento) => {
      if (this.socket !== socket || !this.ativo || typeof evento.data !== 'string') return;
      const eventos = decodificarQuadrosSignalR(evento.data, this.aguardandoHandshake);
      for (const item of eventos) {
        if (item.tipo === 'handshake_ok') {
          this.aguardandoHandshake = false;
          const eraReconexao = this.tentativasReconexao > 0;
          this.tentativasReconexao = 0;
          this.zona.run(() => {
            this._estado.set('conectado');
            if (eraReconexao) {
              this.agendarReconciliacao(false, 0);
            }
          });
        } else if (item.tipo === 'handshake_erro') {
          this.aguardandoHandshake = false;
          this.fecharSocketAtual();
          this.zona.run(() => this.agendarReconexao());
        } else if (item.tipo === 'ping') {
          try {
            socket.send(QUADRO_PING_SIGNALR);
          } catch {
            // O evento onclose cuidará da reconexão.
          }
        } else if (item.tipo === 'conta_alterada') {
          this.zona.run(() => this.tratarAviso(item.aviso));
        } else if (item.tipo === 'encerrado') {
          this.fecharSocketAtual();
          this.zona.run(() => this.agendarReconexao());
        }
      }
    };

    socket.onerror = () => {
      // O evento onclose trata a transição de estado e backoff.
    };

    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = undefined;
      if (!this.ativo) return;
      this.zona.run(() => {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          this._estado.set('offline');
          return;
        }
        this.agendarReconexao();
      });
    };
  }

  private agendarReconexao(): void {
    if (!this.ativo || !this.sessao.autenticada()) return;
    if (this.timerReconexao !== undefined) clearTimeout(this.timerReconexao);

    this._estado.set('reconectando');
    const expoente = Math.min(this.tentativasReconexao, 5);
    const espera = Math.min(RETRY_BASE_MS * 2 ** expoente, RETRY_MAXIMO_MS);
    this.tentativasReconexao += 1;

    this.zona.runOutsideAngular(() => {
      this.timerReconexao = setTimeout(() => {
        this.timerReconexao = undefined;
        this.zona.run(() => this.abrirConexao());
      }, espera);
    });
  }

  private agendarReconciliacao(forcar: boolean, atrasoMs: number): void {
    if (!this.ativo) return;
    if (this.timerDebounce !== undefined) clearTimeout(this.timerDebounce);
    if (atrasoMs <= 0) {
      void this.reconciliarAgora(forcar);
      return;
    }
    this.zona.runOutsideAngular(() => {
      this.timerDebounce = setTimeout(() => {
        this.timerDebounce = undefined;
        this.zona.run(() => void this.reconciliarAgora(forcar));
      }, atrasoMs);
    });
  }

  private agendarVerificacaoPeriodica(): void {
    if (!this.ativo) return;
    if (this.timerPeriodico !== undefined) clearTimeout(this.timerPeriodico);
    const jitter = Math.floor(Math.random() * JITTER_MAXIMO_MS);
    this.zona.runOutsideAngular(() => {
      this.timerPeriodico = setTimeout(() => {
        this.timerPeriodico = undefined;
        if (!this.ativo) return;
        const visivel = typeof document === 'undefined' || document.visibilityState === 'visible';
        const online = typeof navigator === 'undefined' || navigator.onLine !== false;
        if (visivel && online) {
          this.zona.run(() => void this.reconciliarAgora(false));
        }
        this.agendarVerificacaoPeriodica();
      }, INTERVALO_RECONCILIACAO_MS + jitter);
    });
  }

  private fecharSocketAtual(): void {
    const atual = this.socket;
    this.socket = undefined;
    this.aguardandoHandshake = false;
    if (!atual) return;
    atual.onopen = null;
    atual.onmessage = null;
    atual.onerror = null;
    atual.onclose = null;
    try {
      atual.close(1000, 'Encerramento limpo');
    } catch {
      // Ignora erro ao fechar conexão já encerrada.
    }
  }

  private limparTimers(): void {
    if (this.timerReconexao !== undefined) clearTimeout(this.timerReconexao);
    if (this.timerDebounce !== undefined) clearTimeout(this.timerDebounce);
    if (this.timerPeriodico !== undefined) clearTimeout(this.timerPeriodico);
    this.timerReconexao = undefined;
    this.timerDebounce = undefined;
    this.timerPeriodico = undefined;
  }
}
