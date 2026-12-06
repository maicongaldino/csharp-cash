import {
  Component,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
  HostListener,
} from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { HeaderComponent } from '../header/header.component';
import { VERSAO_APLICACAO } from '../../versao-aplicacao';
import { ServicoDeAvisos } from '../../services/servico-de-avisos.service';

import { ServicoDeNotificacoes } from '../../services/servico-de-notificacoes.service';
import type { InsightFinanceiro } from '../../services/insights-financeiros';
import { buscarDestinos, type DestinoBusca } from '../busca-navegacao';

const CHAVE_SIDEBAR = 'csharp-cash-ui-sidebar-compacta';

@Component({
  selector: 'app-shell',
  imports: [RouterModule, HeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './shell.component.html',
})
export class ShellComponent {
  readonly versao = VERSAO_APLICACAO;
  readonly toast = inject(ServicoDeAvisos);
  readonly central = inject(ServicoDeNotificacoes);
  readonly insights = this.central.ativos;
  readonly lidos = this.central.lidos;
  readonly mostrarHistorico = signal(false);
  readonly apenasNaoLidos = signal(false);
  readonly naoLidos = computed(() => this.insights().filter((i) => !this.lidos().has(i.id)));
  readonly notificacoes = computed(() =>
    this.apenasNaoLidos() ? this.naoLidos() : this.insights(),
  );

  marcarLido(id: string): void {
    this.central.marcarLido(id);
  }

  marcarTodosLidos(): void {
    this.central.marcarTodosLidos();
  }

  abrirNotificacoes(dialogo: HTMLDialogElement): void {
    if (dialogo.open) return;
    this.apenasNaoLidos.set(false);
    this.mostrarHistorico.set(false);
    this.retornoFoco =
      document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    dialogo.showModal();
  }

  abrirInsight(insight: InsightFinanceiro, dialogo: HTMLDialogElement): void {
    this.marcarLido(insight.id);
    dialogo.close();
    void this.router.navigate(['/', insight.rota]);
  }

  private readonly router = inject(Router);
  readonly consulta = signal('');
  readonly selecionado = signal(0);
  readonly destinos = computed(() => buscarDestinos(this.consulta()));
  private retornoFoco?: HTMLElement;

  @HostListener('document:keydown', ['$event'])
  atalhoBusca(evento: KeyboardEvent): void {
    if (!(evento.ctrlKey || evento.metaKey) || evento.altKey || evento.shiftKey) return;
    if (evento.key.toLowerCase() !== 'k' || evento.repeat) return;
    const alvo = evento.target;
    if (alvo instanceof HTMLElement && alvo.closest('input, textarea, select, [contenteditable]')) {
      return;
    }
    if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
    const dialogo = document.querySelector<HTMLDialogElement>('#cash-busca');
    if (!dialogo) return;
    evento.preventDefault();
    this.abrirBusca(dialogo);
  }

  abrirBusca(dialogo: HTMLDialogElement): void {
    if (dialogo.open) return;
    this.retornoFoco =
      document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    this.consulta.set('');
    this.selecionado.set(0);
    dialogo.showModal();
    dialogo.querySelector<HTMLInputElement>('input')?.focus();
  }

  fecharBusca(): void {
    this.retornoFoco?.focus();
    this.retornoFoco = undefined;
  }

  pesquisar(valor: string): void {
    this.consulta.set(valor);
    this.selecionado.set(0);
  }

  navegarBusca(evento: KeyboardEvent, dialogo: HTMLDialogElement): void {
    const destinos = this.destinos();
    if (!destinos.length) return;
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      const passo = evento.key === 'ArrowDown' ? 1 : -1;
      this.selecionado.update((i) => (i + passo + destinos.length) % destinos.length);
      dialogo.querySelectorAll('button[data-destino]')[this.selecionado()]?.scrollIntoView({
        block: 'nearest',
      });
    } else if (evento.key === 'Enter') {
      const destino = destinos[this.selecionado()];
      if (destino) {
        evento.preventDefault();
        this.abrirDestino(destino, dialogo);
      }
    }
  }

  abrirDestino(destino: DestinoBusca, dialogo: HTMLDialogElement): void {
    dialogo.close();
    void this.router.navigate(['/', destino.rota]);
  }

  readonly compacto = signal(this.lerPreferencia());
  readonly tabs = [
    { id: 'dashboard', label: 'Dashboard', curto: 'Início' },
    { id: 'fixos', label: 'Fixos', curto: 'Fixos' },
    { id: 'transacoes', label: 'Transações', curto: 'Mov.' },
    { id: 'carteira', label: 'Carteira', curto: 'Cartões' },
    { id: 'planejamento', label: 'Planejamento', curto: 'Metas' },
    { id: 'configuracoes', label: 'Configurações', curto: 'Ajustes' },
  ];

  alternarSidebar(): void {
    this.compacto.update((valor) => !valor);
    try {
      localStorage.setItem(CHAVE_SIDEBAR, String(this.compacto()));
    } catch {
      // A preferência continua válida durante esta sessão.
    }
  }

  pularParaConteudo(evento: MouseEvent, conteudo: HTMLElement): void {
    evento.preventDefault();
    conteudo.focus();
    conteudo.scrollIntoView({ block: 'start' });
  }

  private lerPreferencia(): boolean {
    try {
      return localStorage.getItem(CHAVE_SIDEBAR) === 'true';
    } catch {
      return false;
    }
  }
}
