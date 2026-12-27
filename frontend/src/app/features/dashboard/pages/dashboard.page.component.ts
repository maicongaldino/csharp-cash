import { ValorPrivadoComponent } from '../../../shared/components/valor-privado/valor-privado.component';
import { CentralAnalisesComponent } from '../../../design-system/components/central-analises/central-analises.component';
import type { GrupoAnalises } from '../../../design-system/components/central-analises/navegacao-analises.util';
import { AnaliseComparativaComponent } from '../../../shared/components/analise-comparativa/analise-comparativa.component';
import { MapaDespesasComponent } from '../../../shared/components/mapa-despesas/mapa-despesas.component';
import { criarRascunhoFiltros } from '../../../shared/utils/filtros.util';
import { PainelGraficoComponent } from '../../../design-system/components/painel-grafico/painel-grafico.component';
import { DialogoConfirmacaoComponent } from '../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';
import { BotaoFiltrosComponent } from '../../../design-system/components/botao-filtros/botao-filtros.component';
import { FiltroChipComponent } from '../../../design-system/components/filtro-chip/filtro-chip.component';
import { EstadoVazioComponent } from '../../../design-system/components/estado-vazio/estado-vazio.component';
import { ModoPeriodoComponent } from '../../../design-system/components/modo-periodo/modo-periodo.component';
import { CabecalhoPaginaComponent } from '../../../design-system/components/cabecalho-pagina/cabecalho-pagina.component';
import { AcoesFiltrosComponent } from '../../../design-system/components/acoes-filtros/acoes-filtros.component';
import { SeletorOpcoesComponent } from '../../../design-system/components/seletor-opcoes/seletor-opcoes.component';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import {
  Component,
  afterNextRender,
  computed,
  ElementRef,
  Injector,
  signal,
  inject,
  ChangeDetectionStrategy,
  HostListener,
  viewChild,
} from '@angular/core';

import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormControl } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { InsightsService } from '../../../core/services/insights.service';
import { AvisosService } from '../../../core/services/avisos.service';
import { SessaoService } from '../../../core/auth/sessao.service';
import { PrivacidadeService } from '../../../shared/privacidade/privacidade.service';
import { NovoGastoModalComponent } from '../components/novo-gasto-modal/novo-gasto-modal.component';
import { NovoGastoPayload } from '../models/novo-gasto-payload.model';
import { IconeCategoriaComponent } from '../../../shared/components/icone-categoria/icone-categoria.component';
import { InputDataComponent } from '../../../shared/components/input-data/input-data.component';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { somarValores } from '../../../shared/utils/monetario.util';
import { calcularProjecaoObjetivo } from '../../../shared/utils/objetivo-financeiro.util';
import {
  calcularCompromissosMensais,
  compararJanelasDespesas,
  evolucaoMensal,
  intensidadeDiaria,
  intensidadeHistorica,
} from '../../../shared/utils/inteligencia-financeira.util';
import { GraficoEvolucaoFinanceiraComponent } from '../components/grafico-evolucao-financeira/grafico-evolucao-financeira.component';
import { ConfigService } from '../../../core/services/config.service';
import { FixosService } from '../../../core/services/fixos.service';
import { TransacoesService } from '../../../core/services/transacoes.service';
import { CarteiraService } from '../../../core/services/carteira.service';
import { getIconeCategoria, getRotuloCategoria } from '../../../shared/utils/formatacao.util';
import {
  filtrarTransacoes,
  agruparTransacoes,
  obterTransacoesRecentes,
} from '../../../shared/utils/analise-transacoes.util';
import {
  formatarCompetencia,
  obterAnoMesLocal,
  obterDataLocalISO,
} from '../../../shared/utils/data.util';
import { criarFormularioNovoGasto } from '../forms/novo-gasto.form';
import { protegerFormularios } from '../../../core/utils/protecao-formulario.util';
import { TipoBotaoEnum } from '../../../design-system/models/enums.model';
import { GraficoFluxoDiarioApexComponent } from '../components/grafico-fluxo-diario-apex/grafico-fluxo-diario-apex.component';
import { GraficoSaldoAcumuladoApexComponent } from '../components/grafico-saldo-acumulado-apex/grafico-saldo-acumulado-apex.component';
import { GraficoDonutApexComponent } from '../components/grafico-donut-apex/grafico-donut-apex.component';
import { ObjetivoEconomiaCardComponent } from '../components/objetivo-economia-card/objetivo-economia-card.component';
import { TopCategoriasApexComponent } from '../components/top-categorias-apex/top-categorias-apex.component';

@Component({
  selector: 'app-dashboard-page',
  imports: [
    ValorPrivadoComponent,
    IconeCategoriaComponent,
    CentralAnalisesComponent,
    AnaliseComparativaComponent,
    MapaDespesasComponent,
    DialogoConfirmacaoComponent,
    PainelGraficoComponent,
    BotaoFiltrosComponent,
    FiltroChipComponent,
    EstadoVazioComponent,
    ModoPeriodoComponent,
    CabecalhoPaginaComponent,
    AcoesFiltrosComponent,
    DialogoAdaptativoComponent,
    SeletorOpcoesComponent,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    RouterModule,
    NovoGastoModalComponent,
    InputDataComponent,
    BotaoComponent,
    GraficoFluxoDiarioApexComponent,
    GraficoSaldoAcumuladoApexComponent,
    GraficoDonutApexComponent,
    GraficoEvolucaoFinanceiraComponent,
    ObjetivoEconomiaCardComponent,
    TopCategoriasApexComponent,
  ],
  templateUrl: './dashboard.page.component.html',
  styleUrl: './dashboard.page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPageComponent {
  private readonly confirmacao = viewChild.required(DialogoConfirmacaoComponent);
  readonly sessao = inject(SessaoService);
  readonly privacidade = inject(PrivacidadeService);
  readonly config = inject(ConfigService);
  readonly insights = inject(InsightsService).insights;
  private readonly fixos = inject(FixosService);
  private readonly transacoes = inject(TransacoesService);
  private readonly carteira = inject(CarteiraService);
  private readonly toast = inject(AvisosService);

  readonly valoresOcultos = this.privacidade.valoresOcultos;
  private readonly injector = inject(Injector);
  private readonly navegacaoDashboard = viewChild<ElementRef<HTMLElement>>('navegacaoDashboard');
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly parametrosDaRota = toSignal(this.rota.queryParamMap);
  readonly mostrandoIndicadores = computed(
    () => this.parametrosDaRota()?.get('visao') === 'indicadores',
  );
  readonly visualizacao = signal<'lista' | 'analise'>('lista');
  readonly paginaAnalise = signal('evolucao');
  readonly gruposAnalises: readonly GrupoAnalises[] = [
    {
      id: 'geral',
      rotulo: 'Visão geral',
      paginas: [
        { id: 'evolucao', rotulo: 'Evolução' },
        { id: 'saldo', rotulo: 'Saldo' },
      ],
    },
    {
      id: 'gastos',
      rotulo: 'Gastos',
      paginas: [
        { id: 'categorias', rotulo: 'Categorias' },
        { id: 'frequencia', rotulo: 'Frequência' },
        { id: 'composicao', rotulo: 'Composição' },
      ],
    },
    {
      id: 'tendencias',
      rotulo: 'Tendências',
      paginas: [
        { id: 'comparacao', rotulo: 'Comparação' },
        { id: 'intensidade', rotulo: 'Intensidade' },
      ],
    },
  ];
  readonly visaoDashboard = computed(() => {
    if (this.mostrandoIndicadores()) return 'indicadores';
    if (this.visualizacao() === 'lista') return 'lista';
    return (
      this.gruposAnalises.find((grupo) =>
        grupo.paginas.some((pagina) => pagina.id === this.paginaAnalise()),
      )?.id ?? 'geral'
    );
  });
  readonly rankingAberto = signal(false);
  readonly visaoMapa = signal<'mensal' | 'historico'>('historico');
  readonly diaMapa = signal<string | null>(null);
  readonly filtrosAbertos = signal(false);
  private readonly filtrosVazios = {
    categoria: '',
    pagamento: '',
    busca: '',
    tipo: '',
    origem: '',
  };
  readonly recorte = signal({ ...this.filtrosVazios });
  private readonly estadoRascunho = criarRascunhoFiltros(this.filtrosVazios);
  readonly rascunho = this.estadoRascunho.valor;
  readonly temRecorte = computed(() => Object.values(this.recorte()).some(Boolean));
  readonly pagamentosFiltro = computed(() =>
    [...new Set(this.transacoes.transacoes().map((t) => t.metodoPagamento))].sort(),
  );
  abrirFiltros(): void {
    this.estadoRascunho.carregar(this.recorte());
    this.historicoRascunho.set(this.filtroTodoPeriodo());
    this.mesRascunho.setValue(this.filtroMes());
    this.filtrosAbertos.set(true);
  }
  readonly opcoesFiltroPagamento = computed(() => [
    { valor: '', rotulo: 'Todos' },
    ...this.pagamentosFiltro().map((valor) => ({ valor, rotulo: this.nomePagamento(valor) })),
  ]);

  readonly opcoesFiltroCategoria = computed(() => [
    { valor: '', rotulo: 'Todas' },
    ...this.categoriasDisponiveis().map((valor) => ({ valor, rotulo: valor })),
  ]);

  alterarRascunho(
    chave: 'categoria' | 'pagamento' | 'busca' | 'tipo' | 'origem',
    valor: string,
  ): void {
    this.estadoRascunho.alterar(chave, valor);
  }
  aplicarFiltros(): void {
    this.recorte.set({ ...this.rascunho() });
    this.filtroTodoPeriodo.set(this.historicoRascunho());
    this.filtroMes.set(this.mesRascunho.value);
    this.filtrosAbertos.set(false);
  }
  limparRascunho(): void {
    this.estadoRascunho.limpar();
    this.historicoRascunho.set(false);
    this.mesRascunho.setValue(obterAnoMesLocal());
  }
  removerFiltro(chave: 'categoria' | 'pagamento' | 'busca' | 'tipo' | 'origem'): void {
    this.recorte.update((atual) => ({ ...atual, [chave]: '' }));
  }
  readonly quantidadeFiltros = computed(
    () =>
      Object.values(this.recorte()).filter(Boolean).length +
      Number(this.filtroTodoPeriodo() || this.filtroMes() !== obterAnoMesLocal()),
  );
  readonly filtroAnalise = computed(() => {
    const { tipo, origem, ...recorte } = this.recorte();
    return {
      ...recorte,
      mes: this.filtroTodoPeriodo() ? null : this.filtroMes(),
      tipo:
        tipo === 'receita'
          ? ('receita' as const)
          : tipo === 'despesa'
            ? ('despesa' as const)
            : null,
      origem:
        origem === 'fixo' ? ('fixo' as const) : origem === 'avulso' ? ('avulso' as const) : null,
    };
  });
  readonly gruposPagamento = computed(() =>
    agruparTransacoes(this.transacoes.transacoes(), this.filtroAnalise(), 'pagamento'),
  );
  readonly gruposOrigem = computed(() =>
    ['fixo', 'avulso'].map((origem) => ({
      chave: origem,
      total: somarValores(
        filtrarTransacoes(this.transacoes.transacoes(), { ...this.filtroAnalise(), origem: null })
          .filter((t) => (origem === 'fixo' ? !!t.origemFixoId : !t.origemFixoId))
          .map((t) => t.valor),
      ),
    })),
  );
  selecionarGrupo(chave: 'categoria' | 'pagamento' | 'origem', valor: string): void {
    this.recorte.update((atual) => ({ ...atual, [chave]: atual[chave] === valor ? '' : valor }));
  }
  selecionarCategoriaDespesa(categoria: string): void {
    this.recorte.update((atual) =>
      atual.categoria === categoria
        ? { ...atual, categoria: '' }
        : { ...atual, categoria, tipo: 'despesa' },
    );
  }

  nomePagamento(id: string): string {
    return this.carteira.getNomeMetodo(id);
  }
  revelarNavegacaoDashboard(): void {
    if (window.innerWidth >= 768) return;
    const barra = this.navegacaoDashboard()?.nativeElement;
    if (!barra) return;
    const caixa = barra.getBoundingClientRect();
    const topo = document.querySelector('.cash-header')?.getBoundingClientRect().bottom ?? 0;
    const base = document.querySelector('.cash-nav')?.getBoundingClientRect().top;
    if (caixa.top < topo || caixa.bottom > (base ?? window.innerHeight)) {
      barra.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
  }

  selecionarVisaoDashboard(visao: string): void {
    afterNextRender(() => this.revelarNavegacaoDashboard(), { injector: this.injector });
    if (visao === 'indicadores') {
      void this.router.navigate([], {
        relativeTo: this.rota,
        queryParams: { visao: 'indicadores' },
        queryParamsHandling: 'merge',
      });
      return;
    }
    if (visao === 'lista') {
      this.alterarVisualizacao('lista');
      return;
    }
    const grupo = this.gruposAnalises.find((item) => item.id === visao);
    if (!grupo) return;
    this.alterarVisualizacao('analise');
    this.paginaAnalise.set(grupo.paginas[0].id);
  }

  alterarVisualizacao(modo: 'lista' | 'analise'): void {
    if (modo === 'analise' && this.visualizacao() !== 'analise') {
      this.paginaAnalise.set('evolucao');
    }
    this.visualizacao.set(modo);
    if (this.mostrandoIndicadores()) {
      void this.router.navigate([], {
        relativeTo: this.rota,
        queryParams: { visao: null },
        queryParamsHandling: 'merge',
      });
    }
  }
  readonly parametrosHistorico = computed(() => ({
    periodo: this.periodoTransacoes(),
    ...this.recorte(),
  }));

  readonly filtroTodoPeriodo = signal(false);
  readonly filtroMes = signal<string>(obterAnoMesLocal());
  readonly historicoRascunho = signal(false);
  readonly mesRascunho = new FormControl(obterAnoMesLocal(), { nonNullable: true });

  readonly novoGastoAberto = signal(false);
  readonly novoGastoForm = criarFormularioNovoGasto(inject(FormBuilder));
  readonly TipoBotaoEnum = TipoBotaoEnum;
  readonly salvandoGasto = signal(false);

  constructor() {
    protegerFormularios(
      [this.novoGastoForm],
      () => this.novoGastoForm.dirty,
      () => this.salvandoGasto(),
    );
  }

  podeSair(): boolean | Promise<boolean> {
    if (this.salvandoGasto()) {
      this.toast.info('Aguarde o registro do gasto antes de sair.');
      return false;
    }
    return (
      !this.novoGastoForm.dirty ||
      this.confirmacao().pedirDescarte('Há um novo gasto não salvo. Sair e descartar o rascunho?')
    );
  }

  abrirNovoGasto(): void {
    if (this.salvandoGasto() || this.novoGastoAberto()) return;
    if (!this.novoGastoForm.dirty) {
      this.novoGastoForm.controls.data.setValue(obterDataLocalISO());
    }
    this.novoGastoAberto.set(true);
  }

  fecharNovoGasto(): void {
    if (this.salvandoGasto()) return;
    this.limparNovoGasto();
  }

  private limparNovoGasto(): void {
    this.novoGastoAberto.set(false);
    this.novoGastoForm.reset({
      descricao: '',
      valor: null,
      data: obterDataLocalISO(),
      categoria: 'Geral',
      metodoPagamento: 'DINHEIRO',
    });
  }

  async onSubmitNovoGasto(payload: NovoGastoPayload): Promise<void> {
    if (this.salvandoGasto()) return;
    this.salvandoGasto.set(true);
    this.novoGastoForm.disable({ emitEvent: false });
    try {
      await this.transacoes.adicionar(payload);
      this.toast.sucesso('Gasto registrado! Seu resumo financeiro foi atualizado.');
      this.limparNovoGasto();
    } catch {
      this.toast.erro('Não foi possível salvar o gasto. Seus dados continuam no formulário.');
    } finally {
      this.novoGastoForm.enable({ emitEvent: false });
      this.salvandoGasto.set(false);
    }
  }

  readonly mesFormatado = computed(() => formatarCompetencia(this.filtroMes()));

  readonly tituloFluxoDiario = computed(() =>
    this.filtroTodoPeriodo()
      ? 'Evolução Mensal (Total Gasto)'
      : `Fluxo Diário (${this.mesFormatado()})`,
  );

  readonly totalFixos = computed(() => this.fixos.totalNoMes(this.filtroMes()));

  readonly transacoesFiltradas = computed(() => {
    const todas = this.transacoes.transacoes();
    return filtrarTransacoes(todas, this.filtroAnalise());
  });

  readonly transacoesDistribuicao = computed(() => {
    const filtro = this.filtroAnalise();
    if (filtro.tipo === 'receita') return [];
    return filtrarTransacoes(this.transacoes.transacoes(), {
      ...filtro,
      categoria: null,
      tipo: 'despesa',
    });
  });

  readonly totalGastosDisplay = computed(() => {
    return somarValores(
      this.transacoesFiltradas()
        .filter((t) => t.tipo === 'despesa')
        .map((t) => t.valor),
    );
  });

  readonly temVariasCategorias = computed(
    () => new Set(this.transacoesDistribuicao().map((t) => t.categoria)).size > 1,
  );

  readonly receitasRegistradas = computed(() =>
    somarValores(
      this.transacoesFiltradas()
        .filter((t) => t.tipo === 'receita')
        .map((t) => t.valor),
    ),
  );
  readonly saldoRegistrado = computed(() =>
    somarValores([this.receitasRegistradas(), -this.totalGastosDisplay()]),
  );
  readonly competenciaMapa = computed(() =>
    this.filtroTodoPeriodo() ? obterAnoMesLocal() : this.filtroMes(),
  );
  readonly mapasAnalise = computed(() => {
    if (this.recorte().tipo === 'receita') return [];
    const registros = filtrarTransacoes(this.transacoes.transacoes(), {
      ...this.filtroAnalise(),
      mes: null,
      tipo: 'despesa',
    });
    const competencia = this.competenciaMapa();
    return this.visaoMapa() === 'historico'
      ? intensidadeHistorica(registros, competencia)
      : [{ competencia, ...intensidadeDiaria(registros, competencia) }];
  });
  readonly diaMapaValido = computed(() =>
    this.mapasAnalise().some((mapa) => mapa.dias.some((dia) => dia.data === this.diaMapa()))
      ? this.diaMapa()
      : null,
  );

  readonly recentes = computed(() => obterTransacoesRecentes(this.transacoesFiltradas()));
  readonly temMovimentacoes = computed(() => this.transacoes.transacoes().length > 0);

  readonly comparacaoDespesas = computed(() =>
    this.filtroTodoPeriodo() || this.temRecorte()
      ? null
      : compararJanelasDespesas(this.transacoes.transacoes(), this.filtroMes(), new Date()),
  );
  readonly compromissos = computed(() =>
    calcularCompromissosMensais(
      this.transacoes.transacoes(),
      this.fixos.fixos(),
      this.config.config().rendaMensal,
      new Date(),
    ),
  );
  readonly evolucao = computed(() =>
    evolucaoMensal(
      filtrarTransacoes(this.transacoes.transacoes(), { ...this.filtroAnalise(), mes: null }),
      this.filtroTodoPeriodo() ? obterAnoMesLocal() : this.filtroMes(),
    ),
  );

  readonly diferencaRenda = computed(() =>
    this.filtroTodoPeriodo() || this.temRecorte()
      ? null
      : somarValores([this.config.config().rendaMensal, -this.totalGastosDisplay()]),
  );

  readonly periodoTransacoes = computed(() =>
    this.filtroTodoPeriodo() ? 'historico' : this.filtroMes(),
  );

  readonly projecaoObjetivo = computed(() => {
    const atual = this.config.config();
    return calcularProjecaoObjetivo(
      atual.rendaMensal,
      atual.objetivoFinanceiro,
      atual.dinheiroGuardadoAtual,
      atual.metaEconomiaPorcentagem,
    );
  });

  readonly valorParaGuardar = computed(() => this.projecaoObjetivo().aporteMensal);
  readonly porcentagemConquista = computed(() => this.projecaoObjetivo().progresso);

  readonly categoriasDisponiveis = computed(() => {
    const set = new Set<string>();
    for (const t of this.transacoes.transacoes()) set.add(t.categoria);
    for (const f of this.fixos.fixos()) {
      set.add(f.categoria);
      for (const versao of f.historico ?? []) set.add(versao.categoria);
    }
    return Array.from(set.values());
  });

  @HostListener('document:keydown', ['$event'])
  handleAtalho(e: KeyboardEvent) {
    if (this.valoresOcultos()) return;
    const alvo = e.target;
    if (alvo instanceof HTMLElement && alvo.closest('input, textarea, select, [contenteditable]')) {
      return;
    }
    if (e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      if (!this.novoGastoAberto() && !document.querySelector('dialog[open]')) this.abrirNovoGasto();
    }
  }

  getIconeCategoria = getIconeCategoria;
  getRotuloCategoria = getRotuloCategoria;

  readonly estadoVazio = computed(() => {
    return (
      this.transacoes.transacoes().length === 0 &&
      this.fixos.fixos().length === 0 &&
      this.carteira.cartoes().length === 0
    );
  });
}
