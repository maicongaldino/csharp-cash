import { ValorPrivadoComponent } from '../../../shared/components/valor-privado/valor-privado.component';
import {
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  ChangeDetectionStrategy,
  HostListener,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { filter, map } from 'rxjs';
import { HeaderComponent } from '../header/header.component';
import {
  DATA_BUILD_APLICACAO,
  EXIBIR_METADADOS_TECNICOS,
  METADADOS_BUILD,
  VERSAO_APLICACAO,
} from '../../versao-aplicacao';
import { AvisosService } from '../../services/avisos.service';
import { CarteiraService } from '../../services/carteira.service';
import { InstalacaoPwaService } from '../../services/instalacao-pwa.service';
import { LancamentoRapidoService } from '../../services/lancamento-rapido.service';
import { NotificacoesService } from '../../services/notificacoes.service';
import { TransacoesService } from '../../services/transacoes.service';
import type { InsightFinanceiro } from '../../services/insights-financeiros';
import { PrivacidadeService } from '../../../shared/privacidade/privacidade.service';
import { SessaoService } from '../../auth/sessao.service';
import { SincronizacaoService } from '../../sync/sincronizacao.service';
import { FundoDialogoDirective } from '../../../design-system/directives/fundo-dialogo.directive';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { DialogoConfirmacaoComponent } from '../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';
import { FormularioTransacaoComponent } from '../../../shared/components/formulario-transacao/formulario-transacao.component';
import { GuiaInstalacaoPwaComponent } from '../../../shared/components/guia-instalacao-pwa/guia-instalacao-pwa.component';
import { TipoBotaoEnum } from '../../../design-system/models/enums.model';
import { obterDataLocalISO } from '../../../shared/utils/data.util';
import {
  validarDataCivil,
  validarValorPositivo,
} from '../../../shared/validators/financeiro.validator';
import { validarTextoObrigatorio } from '../../../shared/validators/texto-obrigatorio.validator';

@Component({
  selector: 'app-shell',
  imports: [
    ValorPrivadoComponent,
    RouterModule,
    HeaderComponent,
    FundoDialogoDirective,
    DialogoAdaptativoComponent,
    DialogoConfirmacaoComponent,
    FormularioTransacaoComponent,
    GuiaInstalacaoPwaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './shell.component.css',
  templateUrl: './shell.component.html',
})
export class ShellComponent {
  private readonly router = inject(Router);
  private readonly urlAtual = toSignal(
    this.router.events.pipe(
      filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
      map((evento) => evento.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly exibirFab = computed(() => !this.urlAtual().startsWith('/configuracoes'));
  readonly privacidade = inject(PrivacidadeService);
  readonly sessao = inject(SessaoService);
  readonly sincronizacao = inject(SincronizacaoService);
  readonly instalacao = inject(InstalacaoPwaService);
  readonly lancamentoRapido = inject(LancamentoRapidoService);
  private readonly transacoes = inject(TransacoesService);
  private readonly carteira = inject(CarteiraService);
  private readonly fb = inject(FormBuilder);
  readonly confirmacao = viewChild(DialogoConfirmacaoComponent);
  readonly TipoBotaoEnum = TipoBotaoEnum;
  readonly salvandoRapido = signal(false);
  readonly continuarRapido = signal(false);
  readonly avisoRapido = signal<string | null>(null);
  readonly cartoes = this.carteira.cartoes;
  readonly categoriasDisponiveis = computed(() =>
    Array.from(new Set(this.transacoes.transacoes().map((t) => t.categoria))),
  );
  readonly formRapido = this.fb.group({
    descricao: ['', [validarTextoObrigatorio]],
    valor: [null as number | null, [Validators.required, validarValorPositivo]],
    data: [obterDataLocalISO(), [Validators.required, validarDataCivil]],
    categoria: ['Alimentacao', [Validators.required]],
    metodoPagamento: ['DINHEIRO', [Validators.required]],
  });
  readonly versao = VERSAO_APLICACAO;
  readonly build = METADADOS_BUILD;
  readonly exibirMetadadosTecnicos = EXIBIR_METADADOS_TECNICOS;
  readonly dataBuild = DATA_BUILD_APLICACAO;
  readonly online = signal(navigator.onLine);

  constructor() {
    effect(() => {
      const url = this.urlAtual();
      const consulta = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#', 1)[0] : '';
      if (!consulta) return;
      const params = new URLSearchParams(consulta);
      if (params.get('acao') === 'novo-gasto') {
        this.abrirLancamentoRapido();
        void this.router.navigate([], {
          queryParams: { acao: null },
          queryParamsHandling: 'merge',
          replaceUrl: true,
        });
      }
    });
  }

  rolarParaTopo(rolagem: HTMLElement): void {
    const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reduzido ? 'auto' : 'smooth';
    rolagem.scrollTo({ top: 0, behavior });
    window.scrollTo({ top: 0, behavior });
  }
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

  @HostListener('window:online')
  @HostListener('window:offline')
  atualizarConexao(): void {
    this.online.set(navigator.onLine);
  }

  @HostListener('window:keydown', ['$event'])
  atalhoLancamentoRapido(evento: KeyboardEvent): void {
    if (
      !evento.shiftKey ||
      evento.ctrlKey ||
      evento.altKey ||
      evento.metaKey ||
      evento.key.toLowerCase() !== 'n'
    ) {
      return;
    }
    const alvo = evento.target as HTMLElement | null;
    if (alvo && /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName)) return;
    if (this.router.url.startsWith('/dashboard')) return;
    if (this.lancamentoRapido.aberto() || document.querySelector('dialog[open]')) return;
    evento.preventDefault();
    this.abrirLancamentoRapido();
  }

  abrirLancamentoRapido(): void {
    if (this.salvandoRapido() || this.lancamentoRapido.aberto()) return;
    if (!this.formRapido.dirty) {
      this.formRapido.controls.data.setValue(obterDataLocalISO());
    }
    this.avisoRapido.set(null);
    this.lancamentoRapido.abrir();
  }

  fecharLancamentoRapido(): void {
    if (this.salvandoRapido()) return;
    if (this.formRapido.dirty) {
      this.confirmacao()?.descartar(() => this.limparEFecharRapido());
      return;
    }
    this.limparEFecharRapido();
  }

  private limparEFecharRapido(): void {
    this.formRapido.reset({
      descricao: '',
      valor: null,
      data: obterDataLocalISO(),
      categoria: 'Alimentacao',
      metodoPagamento: 'DINHEIRO',
    });
    this.avisoRapido.set(null);
    this.lancamentoRapido.fechar();
  }

  async salvarLancamentoRapido(evento?: Event): Promise<void> {
    evento?.preventDefault();
    if (this.salvandoRapido()) return;
    if (this.formRapido.invalid) {
      this.formRapido.markAllAsTouched();
      return;
    }
    const { descricao, valor, data, categoria, metodoPagamento } = this.formRapido.getRawValue();
    this.salvandoRapido.set(true);
    this.avisoRapido.set(null);
    try {
      await this.transacoes.adicionar({
        descricao: (descricao ?? '').trim(),
        valor: Number(valor ?? 0),
        data: data ?? obterDataLocalISO(),
        categoria: (categoria ?? 'Outros').trim(),
        metodoPagamento: metodoPagamento ?? 'DINHEIRO',
      });
      const maisRecente = this.transacoes.transacoes()[0];
      if (maisRecente) {
        this.lancamentoRapido.destacarTransacao(maisRecente.id);
      }
      if (this.continuarRapido()) {
        this.formRapido.reset({
          descricao: '',
          valor: null,
          data: data ?? obterDataLocalISO(),
          categoria: categoria ?? 'Alimentacao',
          metodoPagamento: metodoPagamento ?? 'DINHEIRO',
        });
        this.avisoRapido.set('Gasto registrado! Pronto para o próximo.');
        this.toast.sucesso('Gasto registrado no histórico.');
      } else {
        this.limparEFecharRapido();
        this.toast.sucesso('Gasto registrado no histórico.');
      }
    } catch (erro) {
      this.toast.erro(erro instanceof Error ? erro.message : 'Não foi possível registrar o gasto.');
    } finally {
      this.salvandoRapido.set(false);
    }
  }

  readonly toast = inject(AvisosService);
  readonly central = inject(NotificacoesService);
  readonly insights = this.central.ativos;
  readonly lidos = this.central.lidos;
  readonly apenasNaoLidos = signal(false);
  readonly naoLidos = computed(() => this.insights().filter((i) => !this.lidos().has(i.id)));
  readonly totalNaoLidos = computed(() => this.naoLidos().length);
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
  }

  abrirNotificacoes(dialogo: HTMLDialogElement): void {
    if (dialogo.open) return;
    this.apenasNaoLidos.set(false);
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

  private retornoFoco?: HTMLElement;

  restaurarFocoNotificacoes(): void {
    this.retornoFoco?.focus();
    this.retornoFoco = undefined;
  }

  readonly tabs = [
    { id: 'dashboard', label: 'Dashboard', curto: 'Início' },
    { id: 'fixos', label: 'Fixos', curto: 'Fixos' },
    { id: 'transacoes', label: 'Transações', curto: 'Extrato' },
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
