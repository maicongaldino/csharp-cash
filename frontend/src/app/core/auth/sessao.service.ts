import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import {
  ADAPTADOR_SESSAO,
  ErroAutenticacao,
  type ConfiguracaoAutenticacao,
  type DadosSessao,
  type EstadoSessao,
  type OpcoesAtualizarPerfil,
  type PerfilSessao,
} from './sessao.model';

interface EventoSessaoAba {
  readonly tipo: 'entrou' | 'saiu' | 'perfil';
  readonly usuario?: string;
  readonly nome?: string | null;
  readonly fotoUrl?: string | null;
}

const CANAL_SESSAO = 'cash-sessao-web';

@Injectable({ providedIn: 'root' })
export class SessaoService implements OnDestroy {
  private readonly adaptador = inject(ADAPTADOR_SESSAO, { optional: true });

  private readonly _estado = signal<EstadoSessao>('desconhecido');
  private readonly _usuario = signal<string | null>(null);
  private readonly _nome = signal<string | null>(null);
  private readonly _fotoUrl = signal<string | null>(null);
  private readonly _ocupado = signal(false);
  private readonly _erro = signal('');
  private readonly _geracaoSessao = signal(0);

  private restauracaoEmCurso?: Promise<EstadoSessao>;
  private readonly canal?: BroadcastChannel;

  readonly estado = this._estado.asReadonly();
  readonly usuario = this._usuario.asReadonly();
  readonly nome = this._nome.asReadonly();
  readonly fotoUrl = this._fotoUrl.asReadonly();
  readonly ocupado = this._ocupado.asReadonly();
  readonly erro = this._erro.asReadonly();
  readonly geracaoSessao = this._geracaoSessao.asReadonly();

  readonly autenticada = computed(
    () => this._estado() === 'autenticada' && this._usuario() !== null,
  );
  readonly restaurando = computed(() => this._estado() === 'restaurando');
  readonly indisponivel = computed(() => this._estado() === 'indisponivel');

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.canal = new BroadcastChannel(CANAL_SESSAO);
        this.canal.onmessage = (evento: MessageEvent<EventoSessaoAba>) => {
          this.tratarEventoDeOutraAba(evento.data);
        };
      } catch {
        // Sem BroadcastChannel, cada aba reconcilia com o servidor normalmente.
      }
    }
  }

  async restaurar(): Promise<EstadoSessao> {
    if (this.restauracaoEmCurso) return this.restauracaoEmCurso;

    this._estado.set('restaurando');
    this._erro.set('');

    this.restauracaoEmCurso = this.executarRestauracao().finally(() => {
      this.restauracaoEmCurso = undefined;
    });
    return this.restauracaoEmCurso;
  }

  async consultarConfiguracao(): Promise<ConfiguracaoAutenticacao> {
    if (!this.adaptador?.consultarConfiguracao) {
      return { googleHabilitado: false, turnstileSiteKey: null };
    }
    return this.adaptador.consultarConfiguracao();
  }

  async entrar(email: string, senha: string, captchaToken?: string | null): Promise<DadosSessao> {
    this.exigirAdaptador();
    if (this._ocupado() || this.restaurando()) {
      throw new ErroAutenticacao('indisponivel', 'Aguarde a verificação de sessão em andamento.');
    }

    this._ocupado.set(true);
    this._erro.set('');
    try {
      const dados = await this.adaptador!.entrar(email.trim(), senha, captchaToken);
      const usuarioAnterior = this._usuario();
      this._usuario.set(dados.usuario);
      this._nome.set(dados.nome ?? null);
      this._fotoUrl.set(dados.fotoUrl ?? null);
      this._estado.set('autenticada');
      if (usuarioAnterior !== dados.usuario) {
        this._geracaoSessao.update((valor) => valor + 1);
      }
      this.notificarOutrasAbas({
        tipo: 'entrou',
        usuario: dados.usuario,
        nome: dados.nome ?? null,
        fotoUrl: dados.fotoUrl ?? null,
      });
      return dados;
    } catch (erro) {
      const falha = this.normalizarErro(erro, 'Não foi possível entrar na sua conta.');
      this._erro.set(falha.message);
      throw falha;
    } finally {
      this._ocupado.set(false);
    }
  }

  async atualizarPerfil(
    nome: string | null,
    opcoes?: OpcoesAtualizarPerfil,
  ): Promise<PerfilSessao> {
    this.exigirAdaptador();
    if (
      !this.adaptador!.atualizarPerfil &&
      (!this.adaptador!.atualizarNome || opcoes?.removerFoto || opcoes?.fotoUrl !== undefined)
    ) {
      throw new ErroAutenticacao('indisponivel', 'Atualização de perfil não suportada.');
    }
    if (this._ocupado()) {
      throw new ErroAutenticacao('indisponivel', 'Aguarde a operação em andamento.');
    }

    this._ocupado.set(true);
    this._erro.set('');
    try {
      const atualizado: PerfilSessao = this.adaptador!.atualizarPerfil
        ? await this.adaptador!.atualizarPerfil(nome, opcoes)
        : {
            nome: await this.adaptador!.atualizarNome!(nome),
            fotoUrl: this._fotoUrl(),
          };
      this._nome.set(atualizado.nome);
      this._fotoUrl.set(atualizado.fotoUrl);
      this.notificarOutrasAbas({
        tipo: 'perfil',
        nome: atualizado.nome,
        fotoUrl: atualizado.fotoUrl,
      });
      return atualizado;
    } catch (erro) {
      const falha = this.normalizarErro(
        erro,
        opcoes?.removerFoto
          ? 'Não foi possível remover sua foto de perfil agora.'
          : opcoes?.fotoUrl !== undefined
            ? 'Não foi possível atualizar sua foto de perfil agora.'
            : 'Não foi possível salvar seu nome agora.',
      );
      if (falha.codigo === 'nao_autenticado') {
        this.marcarExpirada('Sua sessão expirou. Entre novamente para continuar.');
      }
      throw falha;
    } finally {
      this._ocupado.set(false);
    }
  }

  async atualizarNome(nome: string | null): Promise<string | null> {
    const atualizado = await this.atualizarPerfil(nome);
    return atualizado.nome;
  }

  async atualizarFotoPerfil(fotoUrl: string): Promise<void> {
    await this.atualizarPerfil(this._nome(), { fotoUrl });
  }

  async removerFotoPerfil(): Promise<PerfilSessao> {
    return this.atualizarPerfil(this._nome(), { removerFoto: true });
  }

  async renovar(): Promise<boolean> {
    if (!this.adaptador || !this.autenticada()) return false;
    try {
      const renovada = await this.adaptador.renovar();
      if (!renovada) {
        this.marcarExpirada('Sua sessão expirou. Entre novamente para continuar.');
      }
      return renovada;
    } catch (erro) {
      if (erro instanceof ErroAutenticacao && erro.codigo === 'nao_autenticado') {
        this.marcarExpirada('Sua sessão expirou. Entre novamente para continuar.');
        return false;
      }
      return false;
    }
  }

  async sair(todas = false): Promise<void> {
    if (this._ocupado()) return;

    this._ocupado.set(true);
    this._erro.set('');
    try {
      if (this.adaptador) {
        await this.adaptador.sair(todas).catch((erro) => {
          if (erro instanceof ErroAutenticacao && erro.codigo === 'nao_autenticado') return;
          throw erro;
        });
      }
      this.encerrarEstadoLocal('');
      this.notificarOutrasAbas({ tipo: 'saiu' });
    } catch (erro) {
      const falha = this.normalizarErro(erro, 'Não foi possível encerrar a sessão.');
      this._erro.set(falha.message);
      throw falha;
    } finally {
      this._ocupado.set(false);
    }
  }

  async solicitarExclusaoConta(): Promise<void> {
    this.exigirAdaptador();
    if (this._ocupado()) return;

    this._ocupado.set(true);
    this._erro.set('');
    try {
      await this.adaptador!.solicitarExclusaoConta();
    } catch (erro) {
      const falha = this.normalizarErro(
        erro,
        'Não foi possível enviar o código de confirmação agora.',
      );
      if (falha.codigo === 'nao_autenticado') {
        this.marcarExpirada('Sua sessão expirou. Entre novamente para continuar.');
      }
      throw falha;
    } finally {
      this._ocupado.set(false);
    }
  }

  async confirmarExclusaoConta(codigo: string): Promise<void> {
    this.exigirAdaptador();
    if (this._ocupado()) return;

    this._ocupado.set(true);
    this._erro.set('');
    try {
      await this.adaptador!.confirmarExclusaoConta(codigo.trim());
      this.encerrarEstadoLocal('');
      this.notificarOutrasAbas({ tipo: 'saiu' });
    } catch (erro) {
      const falha = this.normalizarErro(
        erro,
        'Não foi possível concluir a exclusão da conta agora.',
      );
      if (falha.codigo === 'nao_autenticado') {
        this.marcarExpirada('Sua sessão expirou. Entre novamente para continuar.');
      }
      throw falha;
    } finally {
      this._ocupado.set(false);
    }
  }

  marcarExpirada(mensagem = 'Sua sessão expirou. Entre novamente para continuar.'): void {
    const estavaAutenticada = this._estado() === 'autenticada' || this._usuario() !== null;
    this.encerrarEstadoLocal(mensagem);
    if (estavaAutenticada) {
      this.notificarOutrasAbas({ tipo: 'saiu' });
    }
  }

  ngOnDestroy(): void {
    this.canal?.close();
  }

  private async executarRestauracao(): Promise<EstadoSessao> {
    try {
      this.exigirAdaptador();
      const dados = await this.adaptador!.consultar();
      const usuarioAnterior = this._usuario();
      if (dados) {
        this._usuario.set(dados.usuario);
        this._nome.set(dados.nome ?? null);
        this._fotoUrl.set(dados.fotoUrl ?? null);
        this._estado.set('autenticada');
        if (usuarioAnterior !== dados.usuario) {
          this._geracaoSessao.update((valor) => valor + 1);
        }
        return 'autenticada';
      }
      this.encerrarEstadoLocal('');
      return 'nao_autenticada';
    } catch (erro) {
      const falha = this.normalizarErro(
        erro,
        'Serviço indisponível no momento. Tente novamente em instantes.',
      );
      if (falha.codigo === 'nao_autenticado') {
        this.encerrarEstadoLocal('');
        return 'nao_autenticada';
      }
      this._usuario.set(null);
      this._nome.set(null);
      this._fotoUrl.set(null);
      this._estado.set('indisponivel');
      this._erro.set(falha.message);
      return 'indisponivel';
    }
  }

  private encerrarEstadoLocal(mensagem: string): void {
    this._usuario.set(null);
    this._nome.set(null);
    this._fotoUrl.set(null);
    this._estado.set('nao_autenticada');
    this._erro.set(mensagem);
    this._geracaoSessao.update((valor) => valor + 1);
  }

  private tratarEventoDeOutraAba(evento: EventoSessaoAba | null | undefined): void {
    if (!evento) return;
    if (evento.tipo === 'saiu') {
      this.encerrarEstadoLocal('Sessão encerrada em outra aba.');
      return;
    }
    if (evento.tipo === 'perfil') {
      if ('nome' in evento) {
        this._nome.set(evento.nome ?? null);
      }
      if ('fotoUrl' in evento) {
        this._fotoUrl.set(evento.fotoUrl ?? null);
      }
      return;
    }
    if (evento.tipo === 'entrou' && evento.usuario && evento.usuario !== this._usuario()) {
      void this.restaurar();
    }
  }

  private notificarOutrasAbas(evento: EventoSessaoAba): void {
    try {
      this.canal?.postMessage(evento);
    } catch {
      // Falha de broadcast entre abas não interrompe o fluxo local.
    }
  }

  private exigirAdaptador(): void {
    if (!this.adaptador) {
      throw new ErroAutenticacao('indisponivel', 'Adaptador de sessão não configurado.');
    }
  }

  private normalizarErro(erro: unknown, padrao: string): ErroAutenticacao {
    if (erro instanceof ErroAutenticacao) return erro;
    return new ErroAutenticacao('indisponivel', erro instanceof Error ? erro.message : padrao);
  }
}
