import { Injectable, computed, signal } from '@angular/core';
import { AppData } from '../../shared/models/app-data.model';
import { Inject } from '@angular/core';
import { ACESSO_FINANCEIRO, type AcessoFinanceiro } from '../persistence/acesso-financeiro';
import { ConfigService } from './config.service';
import { TransacoesService } from './transacoes.service';
import { FixosService } from './fixos.service';
import { CarteiraService } from './carteira.service';
import { BackupService } from './backup.service';

@Injectable({ providedIn: 'root' })
export class AppStateService {
  private readonly _pronto = signal(false);
  private readonly _mensagem = signal('');
  private readonly _carregando = signal(false);

  readonly pronto = computed(
    () => this._pronto() && ['pronto', 'restaurando'].includes(this.acesso.estado()),
  );
  readonly mensagem = computed(() => this.acesso.mensagem() || this._mensagem());
  private readonly _geracaoDados = signal(0);
  readonly geracaoDados = this._geracaoDados.asReadonly();
  readonly carregando = this._carregando.asReadonly();
  readonly bancoCorrompido = computed(() => this.acesso.estado() === 'corrompido');

  constructor(
    private readonly config: ConfigService,
    private readonly transacoes: TransacoesService,
    private readonly fixos: FixosService,
    private readonly carteira: CarteiraService,
    @Inject(ACESSO_FINANCEIRO) private readonly acesso: AcessoFinanceiro,
    private readonly backup: BackupService,
  ) {}

  async inicializar(): Promise<void> {
    if (this._carregando() || this.pronto()) return;
    this._pronto.set(false);
    this._carregando.set(true);
    this._mensagem.set('');
    try {
      const dados = await this.acesso.carregar();
      this.aplicarDados(dados);
      this._pronto.set(true);
      void this.backup.inicializar();
    } catch (erro) {
      this._mensagem.set(
        erro instanceof Error ? erro.message : 'Não foi possível carregar seus dados.',
      );
    } finally {
      this._carregando.set(false);
    }
  }

  async restaurar(arquivo: File, senha = ''): Promise<string> {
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
    await this.backup.recuperar(arquivo, senha, (dados) => this.substituirDados(dados));
    this._pronto.set(true);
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
