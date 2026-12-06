import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { HeaderComponent } from '../header/header.component';
import { VERSAO_APLICACAO } from '../../versao-aplicacao';
import { ServicoDeAvisos } from '../../services/servico-de-avisos.service';

import { ServicoDeNotificacoes } from '../../services/servico-de-notificacoes.service';
import type { InsightFinanceiro } from '../../services/insights-financeiros';
import { NavegacaoDesktopService } from '../../services/navegacao-desktop.service';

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
  readonly navegacaoDesktop = inject(NavegacaoDesktopService);
  private retornoFoco?: HTMLElement;

  restaurarFocoNotificacoes(): void {
    this.retornoFoco?.focus();
    this.retornoFoco = undefined;
  }

  readonly tabs = [
    { id: 'dashboard', label: 'Dashboard', curto: 'Início' },
    { id: 'fixos', label: 'Fixos', curto: 'Fixos' },
    { id: 'transacoes', label: 'Transações', curto: 'Mov.' },
    { id: 'carteira', label: 'Carteira', curto: 'Cartões' },
    { id: 'planejamento', label: 'Planejamento', curto: 'Metas' },
    { id: 'configuracoes', label: 'Configurações', curto: 'Ajustes' },
  ];

  pularParaConteudo(evento: MouseEvent, conteudo: HTMLElement): void {
    evento.preventDefault();
    conteudo.focus();
    conteudo.scrollIntoView({ block: 'start' });
  }
}
