import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SessaoService } from '../../../core/auth/sessao.service';
import { prepararFotoPerfil } from '../../../shared/utils/imagem-perfil.util';
import { nomeUsuarioValido, normalizarNomeUsuario } from '../../../shared/utils/nome-usuario.util';
import { AvisosService } from '../../../core/services/avisos.service';
import { InstalacaoPwaService } from '../../../core/services/instalacao-pwa.service';
import { MovimentoService } from '../../../core/services/movimento.service';
import { NotificacoesService } from '../../../core/services/notificacoes.service';
import { TemaService } from '../../../core/services/tema.service';
import { SincronizacaoService } from '../../../core/sync/sincronizacao.service';
import { PrivacidadeService } from '../../../shared/privacidade/privacidade.service';
import {
  DATA_BUILD_APLICACAO,
  EXIBIR_METADADOS_TECNICOS,
  METADADOS_BUILD,
  VERSAO_APLICACAO,
} from '../../../core/versao-aplicacao';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { TipoBotaoEnum } from '../../../design-system/models/enums.model';
import { CabecalhoPaginaComponent } from '../../../design-system/components/cabecalho-pagina/cabecalho-pagina.component';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { DialogoConfirmacaoComponent } from '../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';
import { PainelComponent } from '../../../design-system/components/painel/painel.component';

const PADRAO_CODIGO_EXCLUSAO = /^[0-9]{6,10}$/;

@Component({
  selector: 'app-configuracoes-page',
  imports: [
    CabecalhoPaginaComponent,
    PainelComponent,
    RouterLink,
    BotaoComponent,
    DialogoAdaptativoComponent,
    DialogoConfirmacaoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './configuracoes.page.component.css',
  templateUrl: './configuracoes.page.component.html',
})
export class ConfiguracoesPageComponent {
  readonly TipoBotaoEnum = TipoBotaoEnum;
  readonly versao = VERSAO_APLICACAO;
  readonly build = METADADOS_BUILD;
  readonly exibirMetadadosTecnicos = EXIBIR_METADADOS_TECNICOS;
  readonly dataBuild = DATA_BUILD_APLICACAO;
  private readonly router = inject(Router);
  private readonly avisos = inject(AvisosService);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly destruido = inject(DestroyRef);
  readonly sessao = inject(SessaoService);
  readonly sincronizacao = inject(SincronizacaoService);
  readonly confirmacao = viewChild(DialogoConfirmacaoComponent);
  readonly tema = inject(TemaService);
  readonly movimento = inject(MovimentoService);
  readonly privacidade = inject(PrivacidadeService);
  readonly notificacoes = inject(NotificacoesService);
  readonly categoriasNotificacao = [
    {
      id: 'fixos',
      nome: 'Contas recorrentes',
      descricao: 'Avisa quando contas fixas vencem nos próximos dias ou estão em atraso.',
    },
    {
      id: 'planejamento',
      nome: 'Objetivos',
      descricao: 'Avisa sobre marcos de progresso e conclusão das suas metas.',
    },
    {
      id: 'transacoes',
      nome: 'Comparação de gastos',
      descricao: 'Avisa quando há variações relevantes nas despesas em relação ao mês anterior.',
    },
  ] as const;
  readonly instalacao = inject(InstalacaoPwaService);
  readonly secoes = [
    { id: 'conta', nome: 'Conta' },
    { id: 'aparencia', nome: 'Aparência' },
    { id: 'notificacoes', nome: 'Notificações' },
    { id: 'sobre', nome: 'Sobre' },
  ] as const;
  private readonly fragmento = toSignal(inject(ActivatedRoute).fragment);
  readonly secaoAtiva = computed(
    () =>
      this.secoes.find((secao) => secao.id === this.fragmento())?.id ??
      (this.fragmento() === 'instalar-aplicativo' ? 'sobre' : 'conta'),
  );

  readonly nomePerfil = signal('');
  readonly perfilSalvando = signal(false);
  readonly fotoEnviando = signal(false);
  readonly fotoFalhou = signal(false);
  readonly erroPerfil = signal('');
  readonly fotoPerfilVisivel = computed(() => (!this.fotoFalhou() ? this.sessao.fotoUrl() : null));
  readonly perfilAlterado = computed(
    () =>
      normalizarNomeUsuario(this.nomePerfil()) !== normalizarNomeUsuario(this.sessao.nome() ?? ''),
  );
  readonly iniciaisPerfil = computed(() => {
    const nome = (this.sessao.nome() ?? '').trim();
    if (!nome) return 'C#';
    const partes = nome.split(/\s+/).filter(Boolean);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
  });
  readonly estadoSincronizacaoTexto = computed(() => {
    const estado = this.sincronizacao.estado();
    if (estado === 'conectado') return 'Sincronização ativa';
    if (estado === 'offline') return 'Sem conexão';
    return 'Reconectando…';
  });

  readonly exclusaoAberta = signal(false);
  readonly etapaExclusao = signal<'aviso' | 'codigo'>('aviso');
  readonly exclusaoEnviando = signal(false);
  readonly codigoExclusao = signal('');
  readonly erroExclusao = signal('');
  readonly avisoExclusao = signal('');
  readonly segundosReenvio = signal(0);
  private timerReenvio?: ReturnType<typeof setInterval>;

  constructor() {
    effect(() => {
      const atual = this.sessao.nome() ?? '';
      if (!this.perfilSalvando()) {
        this.nomePerfil.set(atual);
      }
    });
    effect(() => {
      this.sessao.fotoUrl();
      this.fotoFalhou.set(false);
    });
    this.destruido.onDestroy(() => clearInterval(this.timerReenvio));
  }

  atualizarNomePerfil(evento: Event): void {
    const alvo = evento.target as HTMLInputElement | null;
    this.nomePerfil.set((alvo?.value ?? '').slice(0, 60));
    if (this.erroPerfil()) {
      this.erroPerfil.set('');
    }
  }

  async salvarPerfil(evento: Event): Promise<void> {
    evento.preventDefault();
    if (
      this.perfilSalvando() ||
      this.fotoEnviando() ||
      this.sessao.ocupado() ||
      !this.perfilAlterado()
    ) {
      return;
    }

    const bruto = this.nomePerfil();
    if (!nomeUsuarioValido(bruto)) {
      this.erroPerfil.set('Use entre 2 e 60 caracteres ou deixe em branco.');
      this.elemento.nativeElement.querySelector<HTMLElement>('#perfil-nome')?.focus();
      return;
    }

    const normalizado = normalizarNomeUsuario(bruto);
    this.perfilSalvando.set(true);
    this.erroPerfil.set('');
    try {
      const salvo = await this.sessao.atualizarNome(normalizado || null);
      this.nomePerfil.set(salvo ?? '');
      this.avisos.sucesso(
        salvo ? 'Nome ou apelido atualizado.' : 'Nome ou apelido removido da conta.',
      );
    } catch (erro) {
      this.erroPerfil.set(
        erro instanceof Error ? erro.message : 'Não foi possível salvar seu nome agora.',
      );
    } finally {
      this.perfilSalvando.set(false);
    }
  }

  async aoSelecionarFoto(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement | null;
    const arquivo = entrada?.files?.[0] ?? null;
    if (entrada) {
      entrada.value = '';
    }
    if (!arquivo || this.perfilSalvando() || this.fotoEnviando() || this.sessao.ocupado()) {
      return;
    }

    this.fotoEnviando.set(true);
    this.erroPerfil.set('');
    try {
      const dataUrl = await prepararFotoPerfil(arquivo);
      await this.sessao.atualizarFotoPerfil(dataUrl);
      this.avisos.sucesso('Foto de perfil atualizada.');
    } catch (erro) {
      this.erroPerfil.set(
        erro instanceof Error
          ? erro.message
          : 'Não foi possível atualizar sua foto de perfil agora.',
      );
    } finally {
      this.fotoEnviando.set(false);
    }
  }

  async removerFotoPerfil(): Promise<void> {
    if (
      this.perfilSalvando() ||
      this.fotoEnviando() ||
      this.sessao.ocupado() ||
      !this.sessao.fotoUrl()
    ) {
      return;
    }

    this.erroPerfil.set('');
    try {
      await this.sessao.removerFotoPerfil();
      this.avisos.sucesso('Foto de perfil removida.');
    } catch (erro) {
      this.erroPerfil.set(
        erro instanceof Error ? erro.message : 'Não foi possível remover sua foto de perfil agora.',
      );
    }
  }

  async sairDesteDispositivo(): Promise<void> {
    if (this.sessao.ocupado()) return;
    try {
      await this.sessao.sair(false);
      await this.router.navigateByUrl('/entrar');
    } catch (erro) {
      this.avisos.erro(
        erro instanceof Error ? erro.message : 'Não foi possível encerrar a sessão.',
      );
    }
  }

  confirmarSaidaGlobal(): void {
    if (this.sessao.ocupado()) return;
    this.confirmacao()?.abrir({
      titulo: 'Sair de todos os dispositivos?',
      descricao:
        'Todas as sessões ativas serão encerradas no servidor. Será necessário entrar novamente em cada dispositivo.',
      acao: 'Sair de todos',
      destrutiva: true,
      executar: async () => {
        try {
          await this.sessao.sair(true);
          await this.router.navigateByUrl('/entrar');
        } catch (erro) {
          this.avisos.erro(
            erro instanceof Error ? erro.message : 'Não foi possível encerrar todas as sessões.',
          );
        }
      },
    });
  }

  abrirExclusaoConta(): void {
    if (this.sessao.ocupado()) return;
    clearInterval(this.timerReenvio);
    this.etapaExclusao.set('aviso');
    this.codigoExclusao.set('');
    this.erroExclusao.set('');
    this.avisoExclusao.set('');
    this.segundosReenvio.set(0);
    this.exclusaoAberta.set(true);
  }

  fecharExclusaoConta(): void {
    if (this.exclusaoEnviando()) return;
    clearInterval(this.timerReenvio);
    this.exclusaoAberta.set(false);
    this.erroExclusao.set('');
    this.avisoExclusao.set('');
    this.codigoExclusao.set('');
  }

  atualizarCodigoExclusao(evento: Event): void {
    const alvo = evento.target as HTMLInputElement | null;
    this.codigoExclusao.set((alvo?.value ?? '').replace(/\D+/g, '').slice(0, 10));
    if (this.erroExclusao()) {
      this.erroExclusao.set('');
    }
  }

  async solicitarCodigoExclusao(reenvio = false): Promise<void> {
    if (this.exclusaoEnviando() || (reenvio && this.segundosReenvio() > 0)) return;
    this.exclusaoEnviando.set(true);
    this.erroExclusao.set('');
    this.avisoExclusao.set('');
    try {
      await this.sessao.solicitarExclusaoConta();
      if (this.destruido.destroyed) return;
      this.iniciarContagemReenvio();
      this.etapaExclusao.set('codigo');
      if (reenvio) {
        this.codigoExclusao.set('');
        this.avisoExclusao.set('Novo código enviado. Use o código mais recente.');
      }
      afterNextRender(
        () =>
          this.elemento.nativeElement.querySelector<HTMLElement>('#excluir-conta-codigo')?.focus(),
        { injector: this.injector },
      );
    } catch (erro) {
      this.erroExclusao.set(
        erro instanceof Error
          ? erro.message
          : 'Não foi possível enviar o código de confirmação agora.',
      );
    } finally {
      this.exclusaoEnviando.set(false);
    }
  }

  async confirmarExclusaoConta(evento: Event): Promise<void> {
    evento.preventDefault();
    if (this.exclusaoEnviando()) return;
    const codigo = this.codigoExclusao().trim();
    if (!PADRAO_CODIGO_EXCLUSAO.test(codigo)) {
      this.erroExclusao.set(
        'Informe o código numérico de 6 a 10 dígitos enviado para o seu e-mail.',
      );
      this.elemento.nativeElement.querySelector<HTMLElement>('#excluir-conta-codigo')?.focus();
      return;
    }

    this.exclusaoEnviando.set(true);
    this.erroExclusao.set('');
    this.avisoExclusao.set('');
    try {
      await this.sessao.confirmarExclusaoConta(codigo);
      clearInterval(this.timerReenvio);
      this.exclusaoAberta.set(false);
      await this.router.navigateByUrl('/entrar?contaExcluida=1');
    } catch (erro) {
      this.erroExclusao.set(
        erro instanceof Error ? erro.message : 'Não foi possível excluir sua conta agora.',
      );
      this.elemento.nativeElement.querySelector<HTMLElement>('#excluir-conta-codigo')?.focus();
    } finally {
      this.exclusaoEnviando.set(false);
    }
  }

  private iniciarContagemReenvio(): void {
    clearInterval(this.timerReenvio);
    this.segundosReenvio.set(60);
    this.timerReenvio = setInterval(() => {
      this.segundosReenvio.update((n) => Math.max(0, n - 1));
      if (this.segundosReenvio() === 0) {
        clearInterval(this.timerReenvio);
      }
    }, 1000);
  }
}
