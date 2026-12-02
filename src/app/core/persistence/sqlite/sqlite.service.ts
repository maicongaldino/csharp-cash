import { Injectable, OnDestroy, signal } from '@angular/core';
import { ErroSqlite, SqliteClient } from './sqlite-client';
import { CartaoRepository } from '../../repositories/cartao.repository';
import { ConfiguracaoRepository } from '../../repositories/configuracao.repository';
import { GastoFixoRepository } from '../../repositories/gasto-fixo.repository';
import { TransacaoRepository } from '../../repositories/transacao.repository';
import { DadosFinanceirosRepository } from '../../repositories/dados-financeiros.repository';

type EstadoBanco = 'inativo' | 'inicializando' | 'pronto' | 'ocupado' | 'restaurando' | 'erro';

@Injectable({ providedIn: 'root' })
export class SqliteService implements OnDestroy {
  private readonly _estado = signal<EstadoBanco>('inativo');
  private readonly _mensagem = signal('');
  private cliente?: SqliteClient;
  private inicializacao?: Promise<void>;

  readonly estado = this._estado.asReadonly();
  readonly mensagem = this._mensagem.asReadonly();

  inicializar(): Promise<void> {
    if (this._estado() === 'pronto') return Promise.resolve();
    if (this.inicializacao) return this.inicializacao;

    this._estado.set('inicializando');
    this._mensagem.set('');
    this.inicializacao = this.abrirBanco().finally(() => {
      this.inicializacao = undefined;
    });
    return this.inicializacao;
  }

  obterRepositories() {
    const cliente = this.cliente;
    if (!cliente || this._estado() !== 'pronto') {
      throw new Error('O banco de dados ainda não está pronto.');
    }

    return {
      dados: new DadosFinanceirosRepository(cliente),
      cartoes: new CartaoRepository(cliente),
      configuracao: new ConfiguracaoRepository(cliente),
      fixos: new GastoFixoRepository(cliente),
      transacoes: new TransacaoRepository(cliente),
    };
  }

  async exportarBackup(): Promise<ArrayBuffer> {
    if (!this.cliente || this._estado() !== 'pronto') {
      throw new Error('O banco de dados ainda não está pronto.');
    }
    return this.cliente.exportarBackup();
  }

  /** Gera uma cópia local verificada para proteger operações de recuperação. */
  async criarBackupSeguranca(): Promise<string> {
    if (!this.cliente || this._estado() !== 'pronto') {
      throw new Error('O banco de dados ainda não está pronto.');
    }
    return this.cliente.criarBackupSeguranca();
  }

  async restaurar(arquivo: ArrayBuffer): Promise<string> {
    if (!this.cliente || this._estado() !== 'pronto') {
      throw new Error('O banco de dados ainda não está pronto.');
    }
    this._estado.set('restaurando');
    try {
      return await this.cliente.restaurar(arquivo);
    } finally {
      this._estado.set('pronto');
    }
  }

  ngOnDestroy(): void {
    const cliente = this.cliente;
    this.cliente = undefined;
    this._estado.set('inativo');
    void cliente?.encerrar().catch(() => undefined);
  }

  private async abrirBanco(): Promise<void> {
    try {
      const urlModulo = new URL('assets/sqlite/vendor/index.mjs', document.baseURI).href;
      this.cliente = new SqliteClient(
        new Worker(new URL('./sqlite.worker', import.meta.url), { type: 'module' }),
        urlModulo,
      );
      await this.cliente.inicializar();
      this._estado.set('pronto');
    } catch (erro) {
      const cliente = this.cliente;
      this.cliente = undefined;
      await cliente?.encerrar().catch(() => undefined);

      this._estado.set(
        erro instanceof ErroSqlite && erro.codigo === 'ocupado' ? 'ocupado' : 'erro',
      );
      this._mensagem.set(
        erro instanceof Error ? erro.message : 'Não foi possível abrir o banco de dados.',
      );
      throw erro;
    }
  }
}
