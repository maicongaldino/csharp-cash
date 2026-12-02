import { Injectable, computed, signal } from '@angular/core';
import { AppData } from '../../shared/models/app-data.model';
import { SqliteService } from '../persistence/sqlite/sqlite.service';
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

  readonly pronto = this._pronto.asReadonly();
  readonly mensagem = this._mensagem.asReadonly();
  readonly carregando = this._carregando.asReadonly();

  constructor(
    private readonly config: ConfigService,
    private readonly transacoes: TransacoesService,
    private readonly fixos: FixosService,
    private readonly carteira: CarteiraService,
    private readonly sqlite: SqliteService,
    private readonly backup: BackupService,
  ) {}

  async inicializar(): Promise<void> {
    if (this._carregando() || this._pronto()) return;
    this._carregando.set(true);
    this._mensagem.set('');
    try {
      await this.sqlite.inicializar();
      const dados = await this.sqlite.obterRepositories().dados.obter();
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
