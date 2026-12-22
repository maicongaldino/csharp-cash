import { Injectable, Inject, computed, effect, inject, signal } from '@angular/core';
import { AppData } from '../../shared/models/app-data.model';
import { SessaoService } from '../auth/sessao.service';
import { AcessoFinanceiroRemotoService } from '../http/acesso-financeiro-remoto.service';
import { criarDadosVazios } from '../http/mapeador-financeiro';
import { ACESSO_FINANCEIRO, type AcessoFinanceiro } from '../persistence/acesso-financeiro';
import { SincronizacaoService } from '../sync/sincronizacao.service';
import { ConfigService } from './config.service';
import { TransacoesService } from './transacoes.service';
import { FixosService } from './fixos.service';
import { CarteiraService } from './carteira.service';

@Injectable({ providedIn: 'root' })
export class AppStateService {
  private readonly sessao = inject(SessaoService);
  private readonly sincronizacao = inject(SincronizacaoService);
  private readonly acessoRemoto = inject(AcessoFinanceiroRemotoService);

  private readonly _pronto = signal(false);
  private readonly _mensagem = signal('');
  private readonly _carregando = signal(false);

  readonly pronto = computed(() => this._pronto() && this.acesso.estado() === 'pronto');
  readonly mensagem = computed(() => this.acesso.mensagem() || this._mensagem());
  private readonly _geracaoDados = signal(0);
  readonly geracaoDados = this._geracaoDados.asReadonly();
  readonly carregando = this._carregando.asReadonly();

  constructor(
    private readonly config: ConfigService,
    private readonly transacoes: TransacoesService,
    private readonly fixos: FixosService,
    private readonly carteira: CarteiraService,
    @Inject(ACESSO_FINANCEIRO) private readonly acesso: AcessoFinanceiro,
  ) {
    let ultimaGeracaoSessao = -1;
    effect(() => {
      const autenticada = this.sessao.autenticada();
      const geracao = this.sessao.geracaoSessao();

      if (!autenticada) {
        if (ultimaGeracaoSessao !== geracao) {
          ultimaGeracaoSessao = geracao;
          this.limparEstadoAutenticado();
        }
        return;
      }

      if (ultimaGeracaoSessao !== geracao) {
        ultimaGeracaoSessao = geracao;
        this.limparEstadoAutenticado();
        void this.inicializar();
      }
    });
  }

  async inicializar(): Promise<void> {
    if (this._carregando() || this.pronto()) return;
    if (!this.sessao.autenticada()) return;

    this._pronto.set(false);
    this._carregando.set(true);
    this._mensagem.set('');
    const geracaoSessao = this.sessao.geracaoSessao();

    try {
      // Assina o hub antes de concluir a carga inicial para reter avisos concorrentes (ADR-0007).
      this.sincronizacao.conectar((dadosAtualizados, trocaGeracao) => {
        if (trocaGeracao) this.substituirDados(dadosAtualizados);
        else this.aplicarDados(dadosAtualizados);
      });

      const dados = await this.acesso.carregar();
      if (geracaoSessao !== this.sessao.geracaoSessao()) return;

      this.aplicarDados(dados);
      this._pronto.set(true);
    } catch (erro) {
      if (geracaoSessao !== this.sessao.geracaoSessao()) return;
      this._mensagem.set(
        erro instanceof Error ? erro.message : 'Não foi possível carregar seus dados.',
      );
    } finally {
      this._carregando.set(false);
    }
  }

  private limparEstadoAutenticado(): void {
    this.sincronizacao.desconectar();
    this.acessoRemoto.limparEstado();
    this._pronto.set(false);
    this._mensagem.set('');
    this.substituirDados(criarDadosVazios());
  }

  private substituirDados(dados: AppData): void {
    this._geracaoDados.update((valor) => valor + 1);
    this.aplicarDados(dados);
  }

  readonly dados = computed<AppData>(() => ({
    transacoes: this.transacoes.transacoes(),
    fixos: this.fixos.fixos(),
    cartoes: this.carteira.cartoes(),
    config: this.config.config(),
  }));

  aplicarDados(dados: AppData): void {
    this.transacoes.set(dados.transacoes);
    this.fixos.set(dados.fixos);
    this.carteira.set(dados.cartoes);
    this.config.set(dados.config);
  }
}
