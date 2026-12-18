import { Injectable, computed, signal } from '@angular/core';
import { AppData } from '../../shared/models/app-data.model';
import { SqliteService } from '../persistence/sqlite/sqlite.service';
import { ConfigService } from './config.service';
import { TransacoesService } from './transacoes.service';
import { FixosService } from './fixos.service';
import { CarteiraService } from './carteira.service';
import { BackupService } from './backup.service';
import { LIMITE_ARQUIVO_RESTAURACAO } from '../persistence/sqlite/restauracao';
import {
  backupCriptografado,
  descriptografarBackup,
  importarSenhaBackup,
  LIMITE_BACKUP_CRIPTOGRAFADO,
} from '../backup/criptografia-backup';

@Injectable({ providedIn: 'root' })
export class AppStateService {
  private readonly _pronto = signal(false);
  private readonly _mensagem = signal('');
  private readonly _carregando = signal(false);

  readonly pronto = computed(
    () => this._pronto() && ['pronto', 'restaurando'].includes(this.sqlite.estado()),
  );
  readonly mensagem = computed(() => this.sqlite.mensagem() || this._mensagem());
  private readonly _geracaoDados = signal(0);
  readonly geracaoDados = this._geracaoDados.asReadonly();
  readonly carregando = this._carregando.asReadonly();
  readonly bancoCorrompido = computed(() => this.sqlite.estado() === 'corrompido');

  constructor(
    private readonly config: ConfigService,
    private readonly transacoes: TransacoesService,
    private readonly fixos: FixosService,
    private readonly carteira: CarteiraService,
    private readonly sqlite: SqliteService,
    private readonly backup: BackupService,
  ) {}

  async inicializar(): Promise<void> {
    if (this._carregando() || this.pronto()) return;
    this._pronto.set(false);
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

  async restaurar(arquivo: File, senha = ''): Promise<string> {
    if (!this.pronto() || this.backup.ocupado()) {
      throw new Error('Aguarde a operação atual antes de restaurar.');
    }
    return this.backup.protegerRestauracao(async () => {
      const snapshot = await this.lerSnapshot(arquivo, senha);
      try {
        return await this.sqlite.restaurar(
          new File([snapshot], 'restauracao.db'),
          () =>
            Promise.all([
              this.config.aguardarPendencias(),
              this.transacoes.aguardarPendencias(),
              this.fixos.aguardarPendencias(),
              this.carteira.aguardarPendencias(),
            ]),
          (dados) => {
            this._geracaoDados.update((valor) => valor + 1);
            this.aplicarDados(dados);
          },
        );
      } finally {
        new Uint8Array(snapshot).fill(0);
      }
    });
  }

  async recuperar(arquivo: File, senha: string): Promise<void> {
    await this.backup.protegerRestauracao(async () => {
      const snapshot = await this.lerSnapshot(arquivo, senha);
      try {
        const dados = await this.sqlite.recuperar(snapshot);
        this._geracaoDados.update((valor) => valor + 1);
        this.aplicarDados(dados);
      } finally {
        if (snapshot.byteLength) new Uint8Array(snapshot).fill(0);
      }
    });
    this._pronto.set(true);
  }

  private async lerSnapshot(arquivo: File, senha: string): Promise<ArrayBuffer> {
    if (arquivo.size > LIMITE_BACKUP_CRIPTOGRAFADO || arquivo.size < 100) {
      throw new Error('Selecione um backup válido com banco de até 32 MiB.');
    }
    const bytes = await arquivo.arrayBuffer();
    if (backupCriptografado(bytes))
      return descriptografarBackup(bytes, await importarSenhaBackup(senha));
    if (arquivo.size > LIMITE_ARQUIVO_RESTAURACAO) {
      throw new Error('Selecione um banco SQLite válido de até 32 MiB.');
    }
    return bytes;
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
