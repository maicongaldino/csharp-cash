import {
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
  ChangeDetectionStrategy,
  HostListener,
} from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { HeaderComponent } from '../header/header.component';
import {
  DATA_BUILD_APLICACAO,
  EXIBIR_METADADOS_TECNICOS,
  METADADOS_BUILD,
  VERSAO_APLICACAO,
} from '../../versao-aplicacao';
import { AvisosService } from '../../services/avisos.service';

import { NotificacoesService } from '../../services/notificacoes.service';
import type { InsightFinanceiro } from '../../services/insights-financeiros';
import { BackupService } from '../../services/backup.service';
import { PrivacidadeService } from '../../services/privacidade.service';
import { SessaoService } from '../../auth/sessao.service';
import { SincronizacaoService } from '../../sync/sincronizacao.service';
import { FundoDialogoDirective } from '../../../design-system/directives/fundo-dialogo.directive';
import { AvisoRecolhivelComponent } from '../../../design-system/components/aviso-recolhivel/aviso-recolhivel.component';
import { DialogoConfirmacaoComponent } from '../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';

@Component({
  selector: 'app-shell',
  imports: [
    RouterModule,
    HeaderComponent,
    AvisoRecolhivelComponent,
    FundoDialogoDirective,
    DialogoConfirmacaoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './shell.component.css',
  templateUrl: './shell.component.html',
})
export class ShellComponent {
  readonly privacidade = inject(PrivacidadeService);
  readonly sessao = inject(SessaoService);
  readonly sincronizacao = inject(SincronizacaoService);
  readonly confirmacao = viewChild(DialogoConfirmacaoComponent);
  readonly versao = VERSAO_APLICACAO;
  readonly build = METADADOS_BUILD;
  readonly exibirMetadadosTecnicos = EXIBIR_METADADOS_TECNICOS;
  readonly dataBuild = DATA_BUILD_APLICACAO;
  private readonly backup = inject(BackupService);
  readonly online = signal(navigator.onLine);
  readonly backupOcupado = this.backup.ocupado;
  readonly situacaoBackup = computed(() => {
    if (this.sessao.modoAutenticado) return { texto: 'Conta conectada', atencao: false };
    const ultimo = this.backup.historico()[0];
    if (this.backup.precisaAtencao()) return { texto: 'Revisar backup', atencao: true };
    if (this.backup.ocupado()) return { texto: 'Backup em operação', atencao: false };
    switch (ultimo?.estado) {
      case 'gravado':
        return { texto: 'Backup gravado', atencao: false };
      case 'download_solicitado':
        return { texto: 'Download solicitado', atencao: false };
      case 'falha':
      case 'sem_destino':
      case 'sem_permissao':
        return { texto: 'Revisar backup', atencao: this.backup.lembretes() };
      default:
        return { texto: 'Backup', atencao: false };
    }
  });
  readonly situacaoSincronizacao = computed(() => {
    if (!this.online()) return { texto: 'Sem conexão', atencao: true };
    switch (this.sincronizacao.estado()) {
      case 'conectado':
        return { texto: 'Tempo real ativo', atencao: false };
      case 'conectando':
        return { texto: 'Conectando…', atencao: false };
      case 'reconectando':
        return { texto: 'Reconectando…', atencao: true };
      case 'offline':
        return { texto: 'Sem conexão', atencao: true };
      default:
        return { texto: 'Sincronizando', atencao: false };
    }
  });
  readonly backupPendente = computed(
    () => !this.sessao.modoAutenticado && this.situacaoBackup().atencao,
  );
  readonly backupRecolhido = linkedSignal({
    source: this.backupPendente,
    computation: () => false,
  });
  readonly backupLido = linkedSignal({ source: this.backupPendente, computation: () => false });
  readonly mostrarBackupNaCentral = computed(
    () =>
      this.backupPendente() &&
      (!this.apenasNaoLidos() || (this.backupRecolhido() && !this.backupLido())),
  );

  async dispensarLembreteBackup(conteudo: HTMLElement, botao: HTMLButtonElement): Promise<void> {
    try {
      await this.backup.configurarLembretes(false);
      if (document.activeElement === botao || document.activeElement === document.body) {
        conteudo.focus();
      }
    } catch {
      this.toast.erro('Não foi possível dispensar o lembrete de backup. Tente novamente.');
    }
  }

  @HostListener('window:online')
  @HostListener('window:offline')
  atualizarConexao(): void {
    this.online.set(navigator.onLine);
  }

  readonly toast = inject(AvisosService);
  readonly central = inject(NotificacoesService);
  readonly insights = this.central.ativos;
  readonly lidos = this.central.lidos;
  readonly mostrarHistorico = signal(false);
  readonly apenasNaoLidos = signal(false);
  readonly naoLidos = computed(() => this.insights().filter((i) => !this.lidos().has(i.id)));
  readonly totalNaoLidos = computed(
    () =>
      this.naoLidos().length +
      Number(this.backupPendente() && this.backupRecolhido() && !this.backupLido()),
  );
  readonly notificacoes = computed(() =>
    this.apenasNaoLidos() ? this.naoLidos() : this.insights(),
  );

  fecharRodape(id: string): void {
    const painel = document.getElementById(id);
    if (painel?.matches(':popover-open')) painel.hidePopover();
  }

  marcarLido(id: string): void {
    this.central.marcarLido(id);
  }

  marcarTodosLidos(): void {
    this.central.marcarTodosLidos();
    if (this.backupPendente()) this.backupLido.set(true);
  }

  revisarBackup(dialogo?: HTMLDialogElement): void {
    this.backupLido.set(true);
    this.backupRecolhido.set(true);
    dialogo?.close();
  }

  abrirNotificacoes(dialogo: HTMLDialogElement): void {
    if (dialogo.open) return;
    this.apenasNaoLidos.set(false);
    this.mostrarHistorico.set(false);
    this.retornoFoco =
      document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    dialogo.showModal();
    dialogo.querySelector<HTMLElement>('#cash-central-titulo')?.focus();
  }

  async abrirInsight(insight: InsightFinanceiro, dialogo: HTMLDialogElement): Promise<void> {
    dialogo.close();
    if (
      await this.router.navigate(['/', insight.rota], { queryParams: insight.parametros ?? {} })
    ) {
      this.marcarLido(insight.id);
    }
  }

  private readonly router = inject(Router);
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

  tratarSaida(todas: boolean): void {
    if (!this.sessao.modoAutenticado) return;
    if (!todas) {
      void this.executarSaida(false);
      return;
    }
    this.confirmacao()?.abrir({
      titulo: 'Sair de todos os dispositivos?',
      descricao:
        'Todas as sessões ativas da sua conta serão encerradas. Será necessário entrar novamente em cada dispositivo.',
      acao: 'Sair de todos',
      destrutiva: true,
      executar: () => this.executarSaida(true),
    });
  }

  private async executarSaida(todas: boolean): Promise<void> {
    try {
      await this.sessao.sair(todas);
      await this.router.navigateByUrl('/entrar');
    } catch (erro) {
      this.toast.erro(erro instanceof Error ? erro.message : 'Não foi possível encerrar a sessão.');
    }
  }
}
