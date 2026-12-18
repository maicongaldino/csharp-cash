import type { AcessoFinanceiro } from '../acesso-financeiro';
import { Injectable, NgZone, OnDestroy, inject, signal } from '@angular/core';
import type { AppData } from '../../../shared/models/app-data.model';
import { ErroSqlite, SqliteClient } from './sqlite-client';
import { CartaoRepository } from '../../repositories/cartao.repository';
import { ConfiguracaoRepository } from '../../repositories/configuracao.repository';
import { GastoFixoRepository } from '../../repositories/gasto-fixo.repository';
import { TransacaoRepository } from '../../repositories/transacao.repository';
import { DadosFinanceirosRepository } from '../../repositories/dados-financeiros.repository';

type EstadoBanco =
  | 'inativo'
  | 'inicializando'
  | 'pronto'
  | 'ocupado'
  | 'restaurando'
  | 'corrompido'
  | 'erro';

@Injectable({ providedIn: 'root' })
export class SqliteService implements OnDestroy, AcessoFinanceiro {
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

  async carregar(): Promise<AppData> {
    await this.inicializar();
    return this.obterRepositories().dados.obter();
  }

  get cartoes() {
    return this.obterRepositories().cartoes;
  }
  get configuracao() {
    return this.obterRepositories().configuracao;
  }
  get fixos() {
    return this.obterRepositories().fixos;
  }
  get transacoes() {
    return this.obterRepositories().transacoes;
  }

  private obterRepositories() {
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

  async recuperar(arquivo: ArrayBuffer): Promise<AppData> {
    if (this.estado() !== 'corrompido') {
      throw new Error('A recuperação está disponível quando o banco está corrompido.');
    }
    const cliente = this.criarCliente();
    this._estado.set('restaurando');
    this.cliente = cliente;
    let confirmado = false;
    try {
      await cliente.recuperar(arquivo);
      confirmado = true;
      const dados = await new DadosFinanceirosRepository(cliente).obter();
      this._mensagem.set('');
      this._estado.set('pronto');
      return dados;
    } catch (erro) {
      this.cliente = undefined;
      await cliente.encerrar().catch(() => undefined);
      this._estado.set(confirmado ? 'erro' : 'corrompido');
      if (confirmado) {
        this._mensagem.set('Banco recuperado. Tente abrir novamente para consultar os dados.');
      }
      throw erro;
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
      this.cliente = this.criarCliente();
      await this.cliente.inicializar();
      this._estado.set('pronto');
    } catch (erro) {
      const cliente = this.cliente;
      this.cliente = undefined;
      await cliente?.encerrar().catch(() => undefined);

      this._estado.set(
        erro instanceof ErroSqlite && erro.codigo !== 'falha' ? erro.codigo : 'erro',
      );
      this._mensagem.set(
        erro instanceof Error ? erro.message : 'Não foi possível abrir o banco de dados.',
      );
      throw erro;
    }
  }

  private criarCliente(): SqliteClient {
    const urlModulo = new URL('assets/sqlite/vendor/index.mjs', document.baseURI).href;
    return new SqliteClient(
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
  }
}
