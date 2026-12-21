import { Injectable, Inject, computed, effect, inject, signal } from '@angular/core';
import { AppData } from '../../shared/models/app-data.model';
import { MODO_OPERACAO } from '../auth/modo-operacao';
import { SessaoService } from '../auth/sessao.service';
import { AcessoFinanceiroRemotoService } from '../http/acesso-financeiro-remoto.service';
import { criarDadosVazios } from '../http/mapeador-financeiro';
import { ACESSO_FINANCEIRO, type AcessoFinanceiro } from '../persistence/acesso-financeiro';
import { SincronizacaoService } from '../sync/sincronizacao.service';
import { ConfigService } from './config.service';
import { TransacoesService } from './transacoes.service';
import { FixosService } from './fixos.service';
import { CarteiraService } from './carteira.service';
import { BackupService } from './backup.service';

@Injectable({ providedIn: 'root' })
export class AppStateService {
  private readonly modo = inject(MODO_OPERACAO);
  private readonly sessao = inject(SessaoService);
  private readonly sincronizacao = inject(SincronizacaoService);
  private readonly acessoRemoto = inject(AcessoFinanceiroRemotoService);

  private readonly _pronto = signal(false);
  private readonly _mensagem = signal('');
  private readonly _carregando = signal(false);

  readonly modoAutenticado = this.modo === 'autenticado';
  readonly pronto = computed(
    () => this._pronto() && ['pronto', 'restaurando'].includes(this.acesso.estado()),
  );
  readonly mensagem = computed(() => this.acesso.mensagem() || this._mensagem());
  private readonly _geracaoDados = signal(0);
  readonly geracaoDados = this._geracaoDados.asReadonly();
  readonly carregando = this._carregando.asReadonly();
  readonly bancoCorrompido = computed(
    () => !this.modoAutenticado && this.acesso.estado() === 'corrompido',
  );

  constructor(
    private readonly config: ConfigService,
    private readonly transacoes: TransacoesService,
    private readonly fixos: FixosService,
    private readonly carteira: CarteiraService,
    @Inject(ACESSO_FINANCEIRO) private readonly acesso: AcessoFinanceiro,
    private readonly backup: BackupService,
  ) {
    if (this.modoAutenticado) {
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
  }

  async inicializar(): Promise<void> {
    if (this._carregando() || this.pronto()) return;
    if (this.modoAutenticado && !this.sessao.autenticada()) return;

    this._pronto.set(false);
    this._carregando.set(true);
    this._mensagem.set('');
    const geracaoSessao = this.sessao.geracaoSessao();

    try {
      if (this.modoAutenticado) {
        // Assina o hub antes de concluir a carga inicial para reter avisos concorrentes (ADR-0007).
        this.sincronizacao.conectar((dadosAtualizados, trocaGeracao) => {
          if (trocaGeracao) this.substituirDados(dadosAtualizados);
          else this.aplicarDados(dadosAtualizados);
        });
      }

      const dados = await this.acesso.carregar();
      if (this.modoAutenticado && geracaoSessao !== this.sessao.geracaoSessao()) return;

      this.aplicarDados(dados);
      this._pronto.set(true);
      if (!this.modoAutenticado) {
        void this.backup.inicializar();
      }
    } catch (erro) {
      if (this.modoAutenticado && geracaoSessao !== this.sessao.geracaoSessao()) return;
      this._mensagem.set(
        erro instanceof Error ? erro.message : 'Não foi possível carregar seus dados.',
      );
    } finally {
      this._carregando.set(false);
    }
  }

  async restaurar(arquivo: File, senha = ''): Promise<string> {
    if (this.modoAutenticado) {
      throw new Error('Arquivos .cashbackup e .db locais não são importados no modo autenticado.');
    }
    if (!this.pronto() || this.backup.ocupado()) {
      throw new Error('Aguarde a operação atual antes de restaurar.');
    }
    return this.backup.restaurar(
      arquivo,
      senha,
      () =>
        Promise.all([
          this.config.aguardarPendencias(),
          this.transacoes.aguardarPendencias(),
          this.fixos.aguardarPendencias(),
          this.carteira.aguardarPendencias(),
        ]),
      (dados) => this.substituirDados(dados),
    );
  }

  async recuperar(arquivo: File, senha: string): Promise<void> {
    if (this.modoAutenticado) {
      throw new Error('Recuperação por arquivo local não se aplica ao modo autenticado.');
    }
    await this.backup.recuperar(arquivo, senha, (dados) => this.substituirDados(dados));
    this._pronto.set(true);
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
