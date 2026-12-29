import {
  Component,
  afterNextRender,
  DestroyRef,
  ElementRef,
  HostListener,
  viewChild,
  Input,
  Output,
  EventEmitter,
  ChangeDetectionStrategy,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { buscarDestinos, type DestinoBusca } from '../busca-navegacao';
import { TemaService } from '../../services/tema.service';
import { InstalacaoPwaService } from '../../services/instalacao-pwa.service';
import { PrivacidadeService } from '../../../shared/privacidade/privacidade.service';
import { SessaoService } from '../../auth/sessao.service';
import {
  EXIBIR_METADADOS_TECNICOS,
  METADADOS_BUILD,
  VERSAO_APLICACAO,
} from '../../versao-aplicacao';

@Component({
  selector: 'app-header',
  imports: [RouterModule],
  host: { class: 'cash-cabecalho-host' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './header.component.html',
})
export class HeaderComponent {
  readonly privacidade = inject(PrivacidadeService);
  readonly sessao = inject(SessaoService);
  readonly instalacao = inject(InstalacaoPwaService);
  @Input() tabs: { id: string; label: string; curto: string }[] = [];
  @Input() totalNaoLidos = 0;
  @Output() notificar = new EventEmitter<void>();
  @Output() sairSessao = new EventEmitter<boolean>();
  @Output() tocarAbaAtiva = new EventEmitter<void>();
  readonly botaoNotificacoes = viewChild<ElementRef<HTMLButtonElement>>('botaoNotificacoes');
  private readonly router = inject(Router);
  private readonly busca = viewChild.required<ElementRef<HTMLElement>>('busca');
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');
  private readonly botaoTema = viewChild.required<ElementRef<HTMLButtonElement>>('botaoTema');
  private readonly perfil = viewChild.required<ElementRef<HTMLElement>>('perfil');
  private readonly navegacao = viewChild.required<ElementRef<HTMLElement>>('navegacao');
  private readonly indicador = viewChild.required<ElementRef<HTMLElement>>('indicador');
  private quadroIndicador = 0;

  readonly versao = VERSAO_APLICACAO;
  readonly build = METADADOS_BUILD;
  readonly exibirMetadadosTecnicos = EXIBIR_METADADOS_TECNICOS;
  readonly buscaAberta = signal(false);
  readonly perfilAberto = signal(false);
  readonly fotoFalhou = signal(false);
  readonly consulta = signal('');
  readonly selecionado = signal(0);
  readonly destinos = computed(() => buscarDestinos(this.consulta()));
  readonly fotoPerfilVisivel = computed(() => (!this.fotoFalhou() ? this.sessao.fotoUrl() : null));
  readonly iniciaisUsuario = computed(() => {
    const nome = this.sessao.nome()?.trim();
    if (!nome) return '';
    const partes = nome.split(/\s+/).filter(Boolean);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
  });
  readonly tema = inject(TemaService);

  constructor() {
    effect(() => {
      this.sessao.fotoUrl();
      this.fotoFalhou.set(false);
    });
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const nav = this.navegacao().nativeElement;
      const observador = new ResizeObserver(() => this.posicionarIndicador(true));
      observador.observe(nav);
      nav.querySelectorAll('a').forEach((link) => observador.observe(link));
      destruir.onDestroy(() => {
        observador.disconnect();
        cancelAnimationFrame(this.quadroIndicador);
      });
    });
  }

  posicionarIndicador(redimensionando = false): void {
    cancelAnimationFrame(this.quadroIndicador);
    const atualizar = () => {
      const ativo =
        this.navegacao().nativeElement.querySelector<HTMLElement>('a[aria-current="page"]');
      const indicador = this.indicador().nativeElement;
      if (!ativo) {
        indicador.style.opacity = '0';
        return;
      }
      const esquerda = ativo.offsetLeft;
      const largura = ativo.offsetWidth;
      if (redimensionando) indicador.style.transition = 'none';
      indicador.style.transform = `translateX(${esquerda}px)`;
      indicador.style.width = `${largura}px`;
      indicador.style.opacity = '1';
      if (redimensionando) {
        // Aplicar a nova geometria antes de restaurar a animação de troca de rota.
        indicador.getBoundingClientRect();
        indicador.style.removeProperty('transition');
      }
    };
    if (redimensionando) atualizar();
    else this.quadroIndicador = requestAnimationFrame(atualizar);
  }

  @HostListener('document:keydown', ['$event'])
  atalhoBusca(evento: KeyboardEvent): void {
    if (!(evento.ctrlKey || evento.metaKey) || evento.altKey || evento.shiftKey) return;
    if (
      evento.key.toLowerCase() !== 'k' ||
      evento.repeat ||
      evento.isComposing ||
      evento.defaultPrevented
    )
      return;
    const alvo = evento.target;
    if (alvo instanceof HTMLElement && alvo.closest('input, textarea, select, [contenteditable]'))
      return;
    if (document.querySelector(':modal, [role="dialog"][aria-modal="true"]')) return;

    evento.preventDefault();
    const busca = this.busca().nativeElement;
    if (!busca.matches(':popover-open')) {
      this.fecharPopover(this.perfil().nativeElement);
      busca.showPopover();
    }
    this.campo().nativeElement.focus();
  }

  fecharComEscape(evento: Event, painel: HTMLElement): void {
    if (!painel.matches(':popover-open')) return;
    evento.preventDefault();
    painel.hidePopover();
  }

  prepararBusca(evento: Event): void {
    if (evento instanceof ToggleEvent && evento.newState === 'open') {
      this.pesquisar('');
      this.campo().nativeElement.value = '';
    }
  }

  sincronizarBusca(): void {
    const aberta = this.busca().nativeElement.matches(':popover-open');
    this.buscaAberta.set(aberta);
    if (aberta) {
      this.campo().nativeElement.focus();
    }
  }

  sincronizarPerfil(): void {
    const aberto = this.perfil().nativeElement.matches(':popover-open');
    this.perfilAberto.set(aberto);
    if (aberto) {
      this.botaoTema().nativeElement.focus();
    }
  }

  pesquisar(valor: string): void {
    this.consulta.set(valor);
    this.selecionado.set(0);
  }

  navegarBusca(evento: KeyboardEvent): void {
    const destinos = this.destinos();
    if (!destinos.length || evento.isComposing) return;
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      const passo = evento.key === 'ArrowDown' ? 1 : -1;
      this.selecionado.update((i) => (i + passo + destinos.length) % destinos.length);
      const opcoes = this.busca().nativeElement.querySelectorAll('[data-destino]');
      opcoes[this.selecionado()]?.scrollIntoView({ block: 'nearest' });
    } else if (evento.key === 'Enter') {
      evento.preventDefault();
      const destino = destinos[this.selecionado()];
      if (destino && !evento.repeat) this.abrirDestino(destino);
    }
  }

  abrirDestino(destino: DestinoBusca): void {
    this.busca().nativeElement.hidePopover();
    void this.router.navigate(['/', destino.rota]);
  }

  alterarTema(): void {
    this.tema.alterar(this.tema.tema() === 'escuro' ? 'claro' : 'escuro');
  }

  abrirNotificacoes(): void {
    this.fecharPopover(this.busca().nativeElement);
    this.fecharPopover(this.perfil().nativeElement);
    this.notificar.emit();
  }

  aoClicarAba(id: string): void {
    const caminhoAtual = this.router.url.split(/[?#]/, 1)[0];
    if (caminhoAtual === '/' + id) {
      this.tocarAbaAtiva.emit();
    }
  }

  solicitarInstalacaoPwa(): void {
    this.fecharPopover(this.perfil().nativeElement);
    void this.instalacao.solicitarInstalacao();
  }

  solicitarSaida(todas: boolean): void {
    this.fecharPopover(this.perfil().nativeElement);
    this.sairSessao.emit(todas);
  }

  private fecharPopover(popover: HTMLElement): void {
    if (popover.matches(':popover-open')) popover.hidePopover();
  }
}
