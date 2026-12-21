import { Injectable, inject, signal } from '@angular/core';
import type { AppData } from '../../shared/models/app-data.model';
import type { Cartao } from '../../shared/models/cartao.model';
import type { GastoFixo } from '../../shared/models/gasto-fixo.model';
import type { Transacao } from '../../shared/models/transacao.model';
import { ErroAutenticacao } from '../auth/sessao.model';
import { SessaoService } from '../auth/sessao.service';
import type { AcessoFinanceiro } from '../persistence/acesso-financeiro';
import { ClienteHttpWebService, ErroHttpApi } from './cliente-http';
import type { CadastrosContaDto, HistoricoDto, MovimentoDto, ReciboDto } from './contratos-api';
import {
  criarDadosVazios,
  criarPayloadCartao,
  criarPayloadFixo,
  criarPayloadPagamento,
  criarPayloadPlano,
  criarPayloadTransacao,
  mapearEstadoRemoto,
  type MapaVersoesConta,
} from './mapeador-financeiro';

const TAMANHO_PAGINA_HISTORICO = 100;

@Injectable({ providedIn: 'root' })
export class AcessoFinanceiroRemotoService implements AcessoFinanceiro {
  private readonly http = inject(ClienteHttpWebService);
  private readonly sessao = inject(SessaoService);

  private readonly _estado = signal<string>('inativo');
  private readonly _mensagem = signal('');
  private readonly _revisaoDados = signal(0);
  private readonly _geracaoConta = signal<string | null>(null);
  private readonly _revisaoConta = signal(0);

  private usuarioAtual: string | null = null;
  private etagCadastros: string | null = null;
  private etagPrimeiraPagina: string | null = null;
  private ultimoSnapshot: AppData | null = null;
  private versoes: MapaVersoesConta = {
    planoId: null,
    planoVersao: 0,
    cartoes: new Map(),
    fixos: new Map(),
  };
  private readonly coresCartao = new Map<string, string>();
  private readonly metodosFixo = new Map<string, string>();

  readonly estado = this._estado.asReadonly();
  readonly mensagem = this._mensagem.asReadonly();
  readonly revisaoDados = this._revisaoDados.asReadonly();
  readonly geracaoConta = this._geracaoConta.asReadonly();
  readonly revisaoConta = this._revisaoConta.asReadonly();

  limparEstado(): void {
    this.usuarioAtual = null;
    this.etagCadastros = null;
    this.etagPrimeiraPagina = null;
    this.ultimoSnapshot = null;
    this._geracaoConta.set(null);
    this._revisaoConta.set(0);
    this.versoes = {
      planoId: null,
      planoVersao: 0,
      cartoes: new Map(),
      fixos: new Map(),
    };
    this.coresCartao.clear();
    this.metodosFixo.clear();
    this._mensagem.set('');
    this._estado.set('inativo');
  }

  async carregar(opcoes: { forcar?: boolean } = {}): Promise<AppData> {
    this.exigirSessaoValida();
    const usuario = this.sessao.usuario()!;
    const geracaoSessaoInicial = this.sessao.geracaoSessao();

    if (this.usuarioAtual !== usuario) {
      this.limparEstado();
      this.usuarioAtual = usuario;
    }

    const forcar = Boolean(opcoes.forcar) || !this.ultimoSnapshot;
    this._mensagem.set('');

    try {
      const respostaCadastros = await this.http.requisitar<CadastrosContaDto>('/api/v1/cadastros', {
        ifNoneMatch: forcar ? null : this.etagCadastros,
        aceitarNaoModificado: !forcar,
      });

      const respostaPrimeiraPagina = await this.http.requisitar<HistoricoDto>(
        `/api/v1/transacoes?pagina=1&tamanho=${TAMANHO_PAGINA_HISTORICO}`,
        {
          ifNoneMatch: forcar ? null : this.etagPrimeiraPagina,
          aceitarNaoModificado: !forcar,
        },
      );

      this.validarSessaoNaoAlterada(geracaoSessaoInicial, usuario);

      if (
        respostaCadastros.status === 304 &&
        respostaPrimeiraPagina.status === 304 &&
        this.ultimoSnapshot
      ) {
        this._estado.set('pronto');
        return this.ultimoSnapshot;
      }

      const cadastros =
        respostaCadastros.status === 304
          ? (await this.http.requisitar<CadastrosContaDto>('/api/v1/cadastros')).dados
          : respostaCadastros.dados;

      let primeiraPagina =
        respostaPrimeiraPagina.status === 304
          ? (
              await this.http.requisitar<HistoricoDto>(
                `/api/v1/transacoes?pagina=1&tamanho=${TAMANHO_PAGINA_HISTORICO}`,
              )
            ).dados
          : respostaPrimeiraPagina.dados;

      if (!cadastros || !primeiraPagina) {
        throw new ErroHttpApi(503, 'indisponivel', 'Resposta incompleta do servidor.');
      }

      const geracaoMudou =
        this._geracaoConta() !== null && this._geracaoConta() !== cadastros.geracao;
      if (geracaoMudou) {
        this.etagCadastros = null;
        this.etagPrimeiraPagina = null;
      }

      const movimentos: MovimentoDto[] = [...primeiraPagina.itens];
      let pagina = 2;
      while (movimentos.length < primeiraPagina.quantidade) {
        const proxima = await this.http.requisitar<HistoricoDto>(
          `/api/v1/transacoes?pagina=${pagina}&tamanho=${TAMANHO_PAGINA_HISTORICO}`,
        );
        this.validarSessaoNaoAlterada(geracaoSessaoInicial, usuario);
        if (!proxima.dados?.itens.length) break;
        if (
          proxima.dados.geracao !== primeiraPagina.geracao ||
          proxima.dados.revisao !== primeiraPagina.revisao
        ) {
          primeiraPagina = proxima.dados;
          return this.carregar({ forcar: true });
        }
        movimentos.push(...proxima.dados.itens);
        pagina += 1;
      }

      this.validarSessaoNaoAlterada(geracaoSessaoInicial, usuario);

      const mapeado = mapearEstadoRemoto(cadastros, movimentos, this.coresCartao, this.metodosFixo);

      this.etagCadastros = respostaCadastros.etag;
      this.etagPrimeiraPagina = respostaPrimeiraPagina.etag;
      this.versoes = mapeado.versoes;
      this.ultimoSnapshot = mapeado.dados;
      this._geracaoConta.set(cadastros.geracao);
      this._revisaoConta.set(Math.max(cadastros.revisao, primeiraPagina.revisao));
      this._estado.set('pronto');
      return mapeado.dados;
    } catch (erro) {
      this.tratarErroOperacao(erro);
      throw erro;
    }
  }

  readonly cartoes = {
    salvar: async (registro: Cartao): Promise<void> => {
      this.exigirSessaoValida();
      this.coresCartao.set(registro.id, registro.cor);
      const versaoEsperada = this.versoes.cartoes.get(registro.id) ?? 0;
      const payload = criarPayloadCartao(registro, versaoEsperada, crypto.randomUUID());
      const recibo = await this.enviarEscrita('/api/v1/cartoes', payload);
      this.versoes.cartoes.set(recibo.id, recibo.versao);
      this.atualizarAposEscrita(recibo);
    },
    definirArquivamento: async (id: string, arquivado: boolean): Promise<void> => {
      this.exigirSessaoValida();
      const atual = this.ultimoSnapshot?.cartoes.find((c) => c.id === id);
      if (!atual) throw new Error('Cartão não encontrado.');
      const atualizado: Cartao = { ...atual, arquivado };
      const versaoEsperada = this.versoes.cartoes.get(id) ?? 0;
      const payload = criarPayloadCartao(atualizado, versaoEsperada, crypto.randomUUID());
      const recibo = await this.enviarEscrita('/api/v1/cartoes', payload);
      this.versoes.cartoes.set(recibo.id, recibo.versao);
      if (this.ultimoSnapshot) {
        this.ultimoSnapshot = {
          ...this.ultimoSnapshot,
          cartoes: this.ultimoSnapshot.cartoes.map((c) => (c.id === id ? atualizado : c)),
        };
      }
      this.atualizarAposEscrita(recibo);
    },
  };

  readonly configuracao = {
    salvar: async (registro: AppData['config']): Promise<void> => {
      this.exigirSessaoValida();
      const id = this.versoes.planoId ?? crypto.randomUUID();
      const payload = criarPayloadPlano(
        registro,
        id,
        this.versoes.planoVersao,
        crypto.randomUUID(),
      );
      const recibo = await this.enviarEscrita('/api/v1/planejamento', payload);
      this.versoes.planoId = recibo.id;
      this.versoes.planoVersao = recibo.versao;
      if (this.ultimoSnapshot) {
        this.ultimoSnapshot = { ...this.ultimoSnapshot, config: registro };
      }
      this.atualizarAposEscrita(recibo);
    },
  };

  readonly fixos = {
    salvar: async (registro: GastoFixo): Promise<void> => {
      this.exigirSessaoValida();
      this.metodosFixo.set(registro.id, registro.metodoPagamento);
      const versaoEsperada = this.versoes.fixos.get(registro.id) ?? 0;
      const payload = criarPayloadFixo(registro, versaoEsperada, crypto.randomUUID());
      const recibo = await this.enviarEscrita('/api/v1/gastos-fixos', payload);
      this.versoes.fixos.set(recibo.id, recibo.versao);
      this.atualizarAposEscrita(recibo);
    },
    remover: async (): Promise<void> => {
      this.exigirSessaoValida();
      throw new Error(
        'A exclusão definitiva de gasto fixo ainda não está disponível na API v1. Encerre a vigência da recorrência.',
      );
    },
  };

  readonly transacoes = {
    salvar: async (registro: Transacao): Promise<void> => {
      this.exigirSessaoValida();
      if (registro.origemFixoId) {
        const versaoFixo = this.versoes.fixos.get(registro.origemFixoId);
        if (!versaoFixo) {
          throw new Error('Gasto fixo não sincronizado. Atualize a tela e tente novamente.');
        }
        const payload = criarPayloadPagamento(registro, versaoFixo, crypto.randomUUID());
        const recibo = await this.enviarEscrita('/api/v1/gastos-fixos/pagamentos', payload);
        this.atualizarAposEscrita(recibo);
        return;
      }

      const jaExiste = this.ultimoSnapshot?.transacoes.some((t) => t.id === registro.id) ?? false;
      if (jaExiste) {
        throw new Error(
          'A edição de lançamentos já confirmados ainda não está disponível na API v1.',
        );
      }

      const payload = criarPayloadTransacao(registro, crypto.randomUUID());
      const recibo = await this.enviarEscrita('/api/v1/transacoes', payload);
      if (this.ultimoSnapshot) {
        this.ultimoSnapshot = {
          ...this.ultimoSnapshot,
          transacoes: [registro, ...this.ultimoSnapshot.transacoes],
        };
      }
      this.atualizarAposEscrita(recibo);
    },
    remover: async (): Promise<void> => {
      this.exigirSessaoValida();
      throw new Error('A exclusão de lançamentos confirmados ainda não está disponível na API v1.');
    },
  };

  async exportarBackup(): Promise<ArrayBuffer> {
    throw new Error(
      'No modo autenticado, os dados são protegidos no servidor sem arquivo SQLite local.',
    );
  }

  async restaurar(): Promise<string> {
    throw new Error('Arquivos .cashbackup e .db locais não são importados no modo autenticado.');
  }

  async recuperar(): Promise<AppData> {
    throw new Error('Recuperação por arquivo local não se aplica ao modo autenticado.');
  }

  snapshotVazio(): AppData {
    return criarDadosVazios();
  }

  private async enviarEscrita(caminho: string, corpo: unknown): Promise<ReciboDto> {
    try {
      const resposta = await this.http.requisitar<ReciboDto>(caminho, {
        metodo: 'POST',
        corpo,
      });
      if (!resposta.dados) {
        throw new ErroHttpApi(503, 'indisponivel', 'Recibo não retornado pelo servidor.');
      }
      return resposta.dados;
    } catch (erro) {
      this.tratarErroOperacao(erro);
      throw erro;
    }
  }

  private atualizarAposEscrita(recibo: ReciboDto): void {
    this.etagCadastros = null;
    this.etagPrimeiraPagina = null;
    if (recibo.revisao > this._revisaoConta()) {
      this._revisaoConta.set(recibo.revisao);
    }
    this._revisaoDados.update((valor) => valor + 1);
  }

  private exigirSessaoValida(): void {
    if (this.sessao.restaurando()) {
      throw new ErroAutenticacao('indisponivel', 'Aguarde a verificação da sua sessão.');
    }
    if (!this.sessao.autenticada() || !this.sessao.usuario()) {
      throw new ErroAutenticacao(
        'nao_autenticado',
        'Entre na sua conta para consultar ou registrar movimentações.',
      );
    }
  }

  private validarSessaoNaoAlterada(geracaoInicial: number, usuarioEsperado: string): void {
    if (
      this.sessao.geracaoSessao() !== geracaoInicial ||
      this.sessao.usuario() !== usuarioEsperado ||
      !this.sessao.autenticada()
    ) {
      throw new ErroAutenticacao('nao_autenticado', 'Sessão alterada durante o carregamento.');
    }
  }

  private tratarErroOperacao(erro: unknown): void {
    if (erro instanceof ErroHttpApi && erro.tipo === 'nao_autenticado') {
      this.limparEstado();
      this.sessao.marcarExpirada(erro.message);
      return;
    }
    if (erro instanceof ErroHttpApi && (erro.tipo === 'indisponivel' || erro.tipo === 'offline')) {
      this._mensagem.set(erro.message);
      if (this._estado() !== 'pronto') {
        this._estado.set('erro');
      }
    }
  }
}
