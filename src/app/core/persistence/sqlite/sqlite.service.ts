import { Injectable, NgZone, OnDestroy, inject, signal } from '@angular/core';
import type { AppData } from '../../../shared/models/app-data.model';
import { ErroSqlite, SqliteClient } from './sqlite-client';
import { CartaoRepository } from '../../repositories/cartao.repository';
import { ConfiguracaoRepository } from '../../repositories/configuracao.repository';
import { GastoFixoRepository } from '../../repositories/gasto-fixo.repository';
import { TransacaoRepository } from '../../repositories/transacao.repository';
import { DadosFinanceirosRepository } from '../../repositories/dados-financeiros.repository';

type EstadoBanco = 'inativo' | 'inicializando' | 'pronto' | 'ocupado' | 'restaurando' | 'erro';

@Injectable({ providedIn: 'root' })
export class SqliteService implements OnDestroy {
  private readonly zona = inject(NgZone);
  private readonly _estado = signal<EstadoBanco>('inativo');
  private readonly _mensagem = signal('');
  private cliente?: SqliteClient;
  private inicializacao?: Promise<void>;

  readonly estado = this._estado.asReadonly();
  readonly mensagem = this._mensagem.asReadonly();
  private readonly _revisaoDados = signal(0);
  readonly revisaoDados = this._revisaoDados.asReadonly();

  inicializar(): Promise<void> {
    if (this._estado() === 'pronto') return Promise.resolve();
    if (this.inicializacao) return this.inicializacao;
    if (this.estado() === 'restaurando') {
      return Promise.reject(new Error('Aguarde a restauração do banco.'));
    }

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

  async restaurar(
    arquivo: File,
    aguardarPendencias: () => Promise<unknown>,
    aplicarDados: (dados: AppData) => void,
  ): Promise<string> {
    const cliente = this.cliente;
    if (!cliente || this.estado() !== 'pronto') {
      throw new Error('O banco de dados ainda não está pronto.');
    }

    this._estado.set('restaurando');
    let confirmada = false;
    try {
      await aguardarPendencias();
      const seguranca = await cliente.restaurar(await arquivo.arrayBuffer());
      confirmada = true;
      aplicarDados(await new DadosFinanceirosRepository(cliente).obter());
      return seguranca;
    } catch (erro) {
      if (confirmada) {
        this._mensagem.set('Banco restaurado. Reabra a aplicação para consultar os dados.');
        this._estado.set('erro');
        this.cliente = undefined;
        await cliente.encerrar().catch(() => undefined);
      }
      throw erro;
    } finally {
      if (this.estado() === 'restaurando') this._estado.set('pronto');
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
        (mensagem) => {
          this.zona.run(() => {
            this._mensagem.set(mensagem);
            this._estado.set('erro');
            this.cliente = undefined;
          });
        },
        () => this.zona.run(() => this._revisaoDados.update((valor) => valor + 1)),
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
