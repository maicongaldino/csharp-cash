import { ValorPrivadoComponent } from '../../../shared/components/valor-privado/valor-privado.component';
import { CentralAnalisesComponent } from '../../../design-system/components/central-analises/central-analises.component';
import type { GrupoAnalises } from '../../../design-system/components/central-analises/navegacao-analises.util';
import { AnaliseComparativaComponent } from '../../../shared/components/analise-comparativa/analise-comparativa.component';
import { MapaDespesasComponent } from '../../../shared/components/mapa-despesas/mapa-despesas.component';
import { criarRascunhoFiltros } from '../../../shared/utils/filtros.util';
import { PainelGraficoComponent } from '../../../design-system/components/painel-grafico/painel-grafico.component';
import { BotaoFiltrosComponent } from '../../../design-system/components/botao-filtros/botao-filtros.component';
import { FiltroChipComponent } from '../../../design-system/components/filtro-chip/filtro-chip.component';
import { EstadoVazioComponent } from '../../../design-system/components/estado-vazio/estado-vazio.component';
import { ModoPeriodoComponent } from '../../../design-system/components/modo-periodo/modo-periodo.component';
import { CabecalhoPaginaComponent } from '../../../design-system/components/cabecalho-pagina/cabecalho-pagina.component';
import { AcoesFiltrosComponent } from '../../../design-system/components/acoes-filtros/acoes-filtros.component';
import { SeletorOpcoesComponent } from '../../../design-system/components/seletor-opcoes/seletor-opcoes.component';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { DialogoConfirmacaoComponent } from '../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';
import {
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  ChangeDetectionStrategy,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AvisosService } from '../../../core/services/avisos.service';
import { ActivatedRoute } from '@angular/router';
import {
  agruparTransacoes,
  AgrupamentoTemporal,
  DimensaoTransacoes,
  filtrarTransacoes,
  interpretarFiltroTransacoes,
  interpretarModoVisualizacao,
  ModoVisualizacao,
  paginarRegistros,
} from '../../../shared/utils/analise-transacoes.util';
import { somarValores } from '../../../shared/utils/monetario.util';
import { dataCivilValida } from '../../../shared/utils/validacao-financeira.util';
import {
  compararJanelasDespesas,
  intensidadeDiaria,
  intensidadeHistorica,
} from '../../../shared/utils/inteligencia-financeira.util';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { TransacoesService } from '../../../core/services/transacoes.service';
import { CarteiraService } from '../../../core/services/carteira.service';
import { LancamentoRapidoService } from '../../../core/services/lancamento-rapido.service';
import { agruparTransacoesPorDia } from '../../../shared/utils/agrupamento-dia.util';
import { getRotuloCategoria } from '../../../shared/utils/formatacao.util';
import {
  formatarCompetencia,
  obterDataLocalISO,
  obterAnoMesLocal,
} from '../../../shared/utils/data.util';
import { FormularioTransacaoComponent } from '../../../shared/components/formulario-transacao/formulario-transacao.component';
import { IconeCategoriaComponent } from '../../../shared/components/icone-categoria/icone-categoria.component';
import { InputDataComponent } from '../../../shared/components/input-data/input-data.component';
import {
  MenuAcoesComponent,
  type AcaoContextual,
} from '../../../design-system/components/menu-acoes/menu-acoes.component';
import { RascunhoTransacaoService } from '../forms/rascunho-transacao.service';
import { AppStateService } from '../../../core/services/app-state.service';
import { TipoBotaoEnum } from '../../../design-system/models/enums.model';
import { Transacao } from '../../../shared/models/transacao.model';
import { gerarCsvTransacoes } from '../utils/exportacao-csv.util';

@Component({
  selector: 'app-transacoes-page',
  imports: [
    ValorPrivadoComponent,
    CentralAnalisesComponent,
    AnaliseComparativaComponent,
    MapaDespesasComponent,
    PainelGraficoComponent,
    BotaoFiltrosComponent,
    FiltroChipComponent,
    EstadoVazioComponent,
    ModoPeriodoComponent,
    CabecalhoPaginaComponent,
    AcoesFiltrosComponent,
    DialogoAdaptativoComponent,
    DialogoConfirmacaoComponent,
    SeletorOpcoesComponent,
    CommonModule,
    ReactiveFormsModule,
    FormularioTransacaoComponent,
    IconeCategoriaComponent,
    InputDataComponent,
    MenuAcoesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './transacoes.page.component.css',
  templateUrl: './transacoes.page.component.html',
})
export class TransacoesPageComponent {
  private readonly confirmacao = viewChild.required(DialogoConfirmacaoComponent);
  private readonly transacoes = inject(TransacoesService);
  private readonly carteira = inject(CarteiraService);
  private readonly toast = inject(AvisosService);
  private readonly lancamentoRapido = inject(LancamentoRapidoService);
  private readonly edicao = inject(RascunhoTransacaoService).obter(
    inject(AppStateService).geracaoDados(),
  );
  readonly salvando = this.edicao.salvando;
  readonly removendo = this.edicao.removendo;
  readonly continuarLancando = signal(false);
  readonly avisoFormulario = signal<string | null>(null);
  readonly transacaoDestacada = this.lancamentoRapido.ultimaTransacaoDestacada;
  readonly acoesTransacao: readonly AcaoContextual[] = [
    { id: 'editar', rotulo: 'Editar' },
    { id: 'excluir', rotulo: 'Excluir', perigo: true },
  ];

  private readonly rota = inject(ActivatedRoute);
  private readonly chaveModo = 'cash.ui.transacoes.modo';
  readonly modoVisualizacao = signal<ModoVisualizacao>(this.lerModo());
  readonly paginaAnalise = signal('categoria');
  readonly gruposAnalises: readonly GrupoAnalises[] = [
    {
      id: 'geral',
      rotulo: 'Visão geral',
      paginas: [{ id: 'data', rotulo: 'Evolução' }],
    },
    {
      id: 'gastos',
      rotulo: 'Gastos',
      paginas: [
        { id: 'categoria', rotulo: 'Categorias' },
        { id: 'pagamento', rotulo: 'Pagamento' },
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
  readonly agrupamento = signal<AgrupamentoTemporal>('dia');
  readonly opcoesAgrupamento: readonly { chave: AgrupamentoTemporal; rotulo: string }[] = [
    { chave: 'dia', rotulo: 'Diário' },
    { chave: 'semana', rotulo: 'Semanal' },
    { chave: 'mes', rotulo: 'Mensal' },
  ];

  private lerModo(): ModoVisualizacao {
    try {
      const preferencia = localStorage.getItem(this.chaveModo);
      return preferencia === null ? 'lista' : interpretarModoVisualizacao(preferencia);
    } catch {
      return 'lista';
    }
  }

  alterarModo(modo: ModoVisualizacao): void {
    this.modoVisualizacao.set(modo);
    try {
      localStorage.setItem(this.chaveModo, modo);
    } catch {
      // Preferência opcional; não impede o uso da tela.
    }
  }

  alterarAgrupamento(agrupamento: AgrupamentoTemporal): void {
    if (this.agrupamento() === agrupamento) return;
    this.agrupamento.set(agrupamento);
    this.filtroData.set(null);
  }

  rotuloTemporal(chave: string): string {
    const [ano, mes, dia] = chave.split('-');
    if (this.agrupamento() === 'mes') return mes + '/' + ano;
    const data = dia + '/' + mes + '/' + ano;
    return this.agrupamento() === 'semana' ? 'Semana de ' + data : data;
  }

  readonly filtroCategoria = signal<string | null>(null);
  readonly filtroPagamento = signal<string | null>(null);
  readonly filtroData = signal<string | null>(null);
  readonly busca = signal('');
  readonly filtroTipo = signal<Transacao['tipo'] | null>(null);
  readonly filtroTodoPeriodo = signal(false);
  readonly filtroMes = signal<string>(obterAnoMesLocal());
  readonly mesRascunho = new FormControl(obterAnoMesLocal(), { nonNullable: true });

  readonly historicoRascunho = signal(false);
  readonly periodoFormatado = computed(() =>
    this.filtroTodoPeriodo() ? 'Todo o histórico' : formatarCompetencia(this.filtroMes()),
  );

  constructor() {
    this.rota.queryParamMap.pipe(takeUntilDestroyed()).subscribe((parametros) => {
      const filtro = interpretarFiltroTransacoes(
        parametros.get('periodo'),
        parametros.get('tipo'),
        obterAnoMesLocal(),
      );
      this.filtroTodoPeriodo.set(filtro.mes === null);
      this.filtroMes.set(filtro.mes ?? obterAnoMesLocal());
      this.referenciaMapa.set(null);
      this.filtroTipo.set(filtro.tipo);
      this.filtroCategoria.set(parametros.get('categoria')?.trim() || null);
      const origem = parametros.get('origem');
      this.filtroOrigem.set(origem === 'fixo' || origem === 'avulso' ? origem : null);
      const pagamento = parametros.get('pagamento');
      this.filtroPagamento.set(pagamento?.trim() || null);
      const data = parametros.get('data');
      this.filtroData.set(dataCivilValida(data) && data.slice(0, 7) === filtro.mes ? data : null);
      if (this.filtroData()) this.agrupamento.set('dia');
      if (parametros.get('modo') === 'lista') this.modoVisualizacao.set('lista');
      this.busca.set(parametros.get('busca') ?? '');
    });
  }

  readonly transacaoForm = this.edicao.formulario;
  readonly TipoBotaoEnum = TipoBotaoEnum;
  readonly editandoId = this.edicao.editandoId;
  readonly formularioAberto = signal(false);

  podeSair(): boolean {
    if (!this.salvando() && !this.removendo()) return true;
    this.toast.info('Aguarde a conclusão da operação antes de sair.');
    return false;
  }

  fecharFormulario(): void {
    if (this.salvando()) return;
    // O rascunho permanece no formulário até salvar ou descartar explicitamente.
    this.formularioAberto.set(false);
  }

  readonly filtrosAbertos = signal(false);
  readonly ordenacao = signal<'recentes' | 'antigos' | 'maior' | 'menor'>('recentes');
  readonly opcoesOrdenacao = [
    { valor: 'recentes', rotulo: 'Mais recentes' },
    { valor: 'antigos', rotulo: 'Mais antigas' },
    { valor: 'maior', rotulo: 'Maior valor' },
    { valor: 'menor', rotulo: 'Menor valor' },
  ] as const;
  private readonly filtrosVazios = {
    busca: '',
    categoria: '',
    pagamento: '',
    tipo: '',
    origem: '',
    data: '',
    ordenacao: 'recentes',
  };
  private readonly estadoRascunho = criarRascunhoFiltros(this.filtrosVazios);
  readonly rascunho = this.estadoRascunho.valor;
  limparRascunho(): void {
    this.estadoRascunho.limpar();
    this.historicoRascunho.set(false);
    this.mesRascunho.setValue(obterAnoMesLocal());
  }
  readonly filtroOrigem = signal<'fixo' | 'avulso' | null>(null);
  readonly quantidadeFiltros = computed(
    () =>
      [
        this.busca(),
        this.filtroCategoria(),
        this.filtroPagamento(),
        this.filtroTipo(),
        this.filtroOrigem(),
        this.filtroData(),
      ].filter(Boolean).length +
      Number(this.filtroTodoPeriodo() || this.filtroMes() !== obterAnoMesLocal()),
  );
  abrirFiltros(): void {
    this.historicoRascunho.set(this.filtroTodoPeriodo());
    this.mesRascunho.setValue(this.filtroMes());
    this.estadoRascunho.carregar({
      busca: this.busca(),
      categoria: this.filtroCategoria() ?? '',
      pagamento: this.filtroPagamento() ?? '',
      tipo: this.filtroTipo() ?? '',
      origem: this.filtroOrigem() ?? '',
      data: this.filtroData() ?? '',
      ordenacao: this.ordenacao(),
    });
    this.filtrosAbertos.set(true);
  }
  readonly opcoesFiltroPagamento = computed(() => [
    { valor: '', rotulo: 'Todos' },
    ...this.pagamentosFiltro().map((valor) => ({ valor, rotulo: this.getNomeMetodo(valor) })),
  ]);

  readonly opcoesFiltroCategoria = computed(() => [
    { valor: '', rotulo: 'Todas' },
    ...this.categoriasFiltro().map((valor) => ({ valor, rotulo: valor })),
  ]);

  alterarRascunho(
    chave: 'busca' | 'categoria' | 'pagamento' | 'tipo' | 'origem' | 'ordenacao',
    valor: string,
  ): void {
    this.estadoRascunho.alterar(chave, valor);
  }
  aplicarFiltros(): void {
    const filtro = this.rascunho();
    this.busca.set(filtro.busca);
    this.ordenacao.set(
      this.opcoesOrdenacao.find((opcao) => opcao.valor === filtro.ordenacao)?.valor ?? 'recentes',
    );
    const periodoMudou =
      this.filtroTodoPeriodo() !== this.historicoRascunho() ||
      (!this.historicoRascunho() && this.filtroMes() !== this.mesRascunho.value);
    this.filtroTodoPeriodo.set(this.historicoRascunho());
    this.filtroMes.set(this.mesRascunho.value);
    if (periodoMudou) this.referenciaMapa.set(null);
    this.filtroData.set(periodoMudou ? null : filtro.data || null);
    this.filtroCategoria.set(filtro.categoria || null);
    this.filtroPagamento.set(filtro.pagamento || null);
    this.filtroTipo.set(
      filtro.tipo === 'despesa' || filtro.tipo === 'receita' ? filtro.tipo : null,
    );
    this.filtroOrigem.set(
      filtro.origem === 'fixo' || filtro.origem === 'avulso' ? filtro.origem : null,
    );
    this.filtrosAbertos.set(false);
  }

  readonly filtroAtual = computed(() => ({
    mes: this.filtroTodoPeriodo() ? null : this.filtroMes(),
    tipo: this.filtroTipo(),
    categoria: this.filtroCategoria(),
    pagamento: this.filtroPagamento(),
    data: this.filtroData(),
    agrupamento: this.agrupamento(),
    busca: this.busca(),
    origem: this.filtroOrigem(),
  }));

  readonly transacoesFiltradas = computed(() =>
    filtrarTransacoes(this.transacoes.transacoes(), this.filtroAtual()).sort((a, b) => {
      switch (this.ordenacao()) {
        case 'antigos':
          return a.data.localeCompare(b.data);
        case 'maior':
          return b.valor - a.valor;
        case 'menor':
          return a.valor - b.valor;
        default:
          return b.data.localeCompare(a.data);
      }
    }),
  );

  private readonly paginaSolicitada = linkedSignal(() => {
    // Reiniciar a apresentação sempre que o recorte ou a ordenação mudar.
    this.filtroAtual();
    this.ordenacao();
    return 1;
  });
  readonly paginacao = computed(() =>
    paginarRegistros(this.transacoesFiltradas(), this.paginaSolicitada()),
  );
  readonly agrupadoPorDia = computed(
    () => this.ordenacao() === 'recentes' || this.ordenacao() === 'antigos',
  );
  readonly gruposDoDia = computed(() => agruparTransacoesPorDia(this.paginacao().registros));
  private readonly inicioHistorico = viewChild<ElementRef<HTMLElement>>('inicioHistorico');

  alterarPagina(pagina: number): void {
    const atual = this.paginacao();
    if (this.salvando() || this.removendo() || pagina < 1 || pagina > atual.paginas) return;
    if (pagina === atual.pagina) return;
    this.paginaSolicitada.set(pagina);
    const inicio = this.inicioHistorico()?.nativeElement;
    inicio?.focus({ preventScroll: true });
    inicio?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  readonly totalSelecionado = computed(() =>
    somarValores(this.transacoesFiltradas().map((t) => t.valor)),
  );

  readonly resumoSelecionado = computed(() => {
    const lista = this.transacoesFiltradas();
    let temReceita = false;
    let temDespesa = false;
    for (const t of lista) {
      if (t.tipo === 'receita') temReceita = true;
      else temDespesa = true;
      if (temReceita && temDespesa) break;
    }
    if (temReceita && temDespesa) {
      const saldo = somarValores(lista.map((t) => (t.tipo === 'despesa' ? -t.valor : t.valor)));
      return {
        misto: true,
        valor: Math.abs(saldo),
        sinal: saldo < 0 ? '-' : '+',
        positivo: saldo >= 0,
      };
    }
    return {
      misto: false,
      valor: this.totalSelecionado(),
      sinal: '',
      positivo: temReceita,
    };
  });

  readonly dimensoes: readonly { chave: DimensaoTransacoes; titulo: string }[] = [
    { chave: 'categoria', titulo: 'Por categoria' },
    { chave: 'pagamento', titulo: 'Por forma de pagamento' },
    { chave: 'data', titulo: 'Evolução das movimentações' },
  ];

  readonly comparativo = computed(() => {
    if (this.filtroTodoPeriodo() || this.filtroTipo() === 'receita') return null;
    const registros = filtrarTransacoes(this.transacoes.transacoes(), {
      ...this.filtroAtual(),
      mes: null,
      categoria: null,
      data: null,
    });
    return compararJanelasDespesas(registros, this.filtroMes(), new Date());
  });
  readonly visaoMapa = signal<'mensal' | 'historico'>('mensal');
  private readonly referenciaMapa = signal<string | null>(null);
  readonly mapaHistorico = computed(() => {
    const registros = filtrarTransacoes(this.transacoes.transacoes(), {
      ...this.filtroAtual(),
      mes: null,
      data: null,
      tipo: 'despesa',
    });
    return intensidadeHistorica(registros, this.referenciaMapa() ?? this.filtroMes());
  });

  alterarVisaoMapa(visao: 'mensal' | 'historico'): void {
    if (visao === this.visaoMapa()) return;
    if (visao === 'historico') this.referenciaMapa.set(this.filtroMes());
    this.visaoMapa.set(visao);
  }

  readonly mapaGastos = computed(() => {
    if (this.filtroTodoPeriodo() || this.filtroTipo() === 'receita') return null;
    const registros = filtrarTransacoes(this.transacoes.transacoes(), {
      ...this.filtroAtual(),
      data: null,
      tipo: 'despesa',
    });
    return intensidadeDiaria(registros, this.filtroMes());
  });
  readonly mapasExibidos = computed(() => {
    const mapa = this.mapaGastos();
    if (!mapa) return [];
    return this.visaoMapa() === 'historico'
      ? this.mapaHistorico()
      : [{ competencia: this.filtroMes(), ...mapa }];
  });
  readonly diasMapa = computed(() => this.mapasExibidos().flatMap((mes) => mes.dias));
  readonly diaMapaSelecionado = computed(() =>
    this.agrupamento() === 'dia'
      ? this.diasMapa().find((dia) => dia.data === this.filtroData())
      : undefined,
  );

  consultarDiaMapa(data: string): void {
    if (!data) {
      if (this.agrupamento() === 'dia') this.filtroData.set(null);
      return;
    }
    if (this.diaMapaSelecionado()?.data === data) return;
    if (this.diasMapa().some((dia) => dia.data === data)) this.selecionarDia(data);
  }

  selecionarCategoriaDespesa(categoria: string): void {
    const selecionada = this.filtroCategoria() === categoria;
    if (!selecionada) this.filtroTipo.set('despesa');
    this.filtroCategoria.set(selecionada ? null : categoria);
  }

  selecionarDia(data: string): void {
    const selecionado = this.agrupamento() === 'dia' && this.filtroData() === data;
    this.agrupamento.set('dia');
    if (!selecionado) {
      if (this.visaoMapa() === 'historico' && this.referenciaMapa() === null) {
        this.referenciaMapa.set(this.filtroMes());
      }
      this.filtroTipo.set('despesa');
      this.filtroMes.set(data.slice(0, 7));
    }
    this.filtroData.set(selecionado ? null : data);
  }

  readonly graficos = computed(() =>
    this.dimensoes.map((dimensao) => {
      const grupos = agruparTransacoes(
        this.transacoes.transacoes(),
        this.filtroAtual(),
        dimensao.chave,
      );
      const maximo = grupos.reduce((maior, grupo) => Math.max(maior, grupo.total), 1);
      return { ...dimensao, grupos, maximo };
    }),
  );

  readonly categoriasFiltro = computed(() =>
    [...new Set(this.transacoes.transacoes().map((t) => t.categoria))].sort(),
  );

  readonly pagamentosFiltro = computed(() =>
    [...new Set(this.transacoes.transacoes().map((t) => t.metodoPagamento))].sort(),
  );

  selecionarGrupo(dimensao: DimensaoTransacoes, chave: string): void {
    const filtro =
      dimensao === 'categoria'
        ? this.filtroCategoria
        : dimensao === 'pagamento'
          ? this.filtroPagamento
          : this.filtroData;
    filtro.update((atual) => (atual === chave ? null : chave));
  }

  limparFiltros(): void {
    this.referenciaMapa.set(null);
    this.visaoMapa.set('mensal');
    this.filtroOrigem.set(null);
    this.filtroTipo.set(null);
    this.filtroCategoria.set(null);
    this.filtroPagamento.set(null);
    this.filtroData.set(null);
    this.busca.set('');
    this.filtroTodoPeriodo.set(false);
    this.filtroMes.set(obterAnoMesLocal());
  }

  async adicionarTransacao(event: Event): Promise<void> {
    event.preventDefault();
    if (this.transacaoForm.invalid) {
      this.transacaoForm.markAllAsTouched();
      return;
    }
    if (this.salvando() || this.removendo()) return;
    this.salvando.set(true);
    this.transacaoForm.disable({ emitEvent: false });
    try {
      const valoresFormulario = this.transacaoForm.getRawValue();
      const idAtual = this.editandoId();
      if (idAtual) {
        await this.transacoes.atualizar(idAtual, {
          descricao: (valoresFormulario.descricao ?? '').trim(),
          valor: Number(valoresFormulario.valor ?? 0),
          data: valoresFormulario.data ?? obterDataLocalISO(),
          categoria: (valoresFormulario.categoria ?? 'Outros').trim(),
          metodoPagamento: valoresFormulario.metodoPagamento ?? 'DINHEIRO',
        });
        this.lancamentoRapido.destacarTransacao(idAtual);
        this.editandoId.set(null);
      } else {
        await this.transacoes.adicionar({
          descricao: (valoresFormulario.descricao ?? '').trim(),
          valor: Number(valoresFormulario.valor ?? 0),
          data: valoresFormulario.data ?? obterDataLocalISO(),
          categoria: (valoresFormulario.categoria ?? 'Outros').trim(),
          metodoPagamento: valoresFormulario.metodoPagamento ?? 'DINHEIRO',
        });
        const maisRecente = this.transacoes.transacoes()[0];
        if (maisRecente) {
          this.lancamentoRapido.destacarTransacao(maisRecente.id);
        }
      }
      if (!idAtual && this.continuarLancando()) {
        this.avisoFormulario.set('Gasto registrado! Pronto para o próximo.');
        this.toast.sucesso('Gasto registrado!');
        this.transacaoForm.reset({
          descricao: '',
          valor: null,
          data: valoresFormulario.data ?? obterDataLocalISO(),
          categoria: valoresFormulario.categoria ?? 'Outros',
          metodoPagamento: valoresFormulario.metodoPagamento ?? 'DINHEIRO',
        });
      } else {
        this.avisoFormulario.set(null);
        this.formularioAberto.set(false);
        this.toast.sucesso(idAtual ? 'Transação atualizada!' : 'Gasto registrado!');
        this.transacaoForm.reset({
          descricao: '',
          valor: null,
          data: obterDataLocalISO(),
          categoria: 'Outros',
          metodoPagamento: 'DINHEIRO',
        });
      }
    } catch {
      this.toast.erro(
        'Não foi possível salvar. Tente novamente. Seus dados continuam no formulário.',
      );
    } finally {
      this.transacaoForm.enable({ emitEvent: false });
      this.salvando.set(false);
    }
  }

  removerTransacao(id: string): void {
    if (this.removendo() || this.salvando()) return;
    this.confirmacao().abrir({
      titulo: 'Excluir esta transação?',
      descricao: 'Esta exclusão é permanente.',
      acao: 'Excluir transação',
      destrutiva: true,
      executar: () => this.confirmarExclusao(id),
    });
  }

  private async confirmarExclusao(id: string): Promise<void> {
    if (this.removendo() || this.salvando()) return;
    this.removendo.set(true);
    try {
      await this.transacoes.remover(id);
      this.paginaSolicitada.set(this.paginacao().pagina);
      if (this.editandoId() === id) {
        this.editandoId.set(null);
        this.transacaoForm.reset({
          descricao: '',
          valor: null,
          data: obterDataLocalISO(),
          categoria: 'Outros',
          metodoPagamento: 'DINHEIRO',
        });
      }
      this.toast.sucesso('Transação excluída.');
    } catch {
      this.toast.erro('Não foi possível concluir a operação. Tente novamente.');
    } finally {
      this.removendo.set(false);
    }
  }

  cartoes() {
    return this.carteira.cartoes();
  }

  getNomeMetodo(m: string) {
    return this.carteira.getNomeMetodo(m);
  }

  getRotuloCategoria = getRotuloCategoria;
  executarAcaoTransacao(acao: string, transacao: Transacao): void {
    if (acao === 'editar') this.iniciarEdicaoTransacao(transacao);
    if (acao === 'excluir') this.removerTransacao(transacao.id);
  }

  iniciarEdicaoTransacao(t: Transacao) {
    if (this.salvando() || this.removendo()) return;
    if (this.transacaoForm.dirty) {
      this.confirmacao().descartar(
        () => this.editarTransacao(t),
        'O rascunho atual será perdido ao editar outra transação.',
      );
      return;
    }
    this.editarTransacao(t);
  }

  private editarTransacao(t: Transacao): void {
    this.transacaoForm.markAsPristine();
    this.editandoId.set(t.id);
    this.formularioAberto.set(true);
    this.transacaoForm.patchValue({
      descricao: t.descricao,
      valor: t.valor,
      data: t.data,
      categoria: t.categoria,
      metodoPagamento: t.metodoPagamento,
    });
  }
  cancelarEdicaoTransacao() {
    if (this.salvando() || this.removendo()) return;
    if (this.transacaoForm.dirty) {
      this.confirmacao().descartar(() => this.descartarEdicao());
      return;
    }
    this.descartarEdicao();
  }

  private descartarEdicao(): void {
    this.formularioAberto.set(false);
    this.editandoId.set(null);
    this.transacaoForm.reset({
      descricao: '',
      valor: null,
      data: obterDataLocalISO(),
      categoria: 'Outros',
      metodoPagamento: 'DINHEIRO',
    });
  }
  exportarCSV() {
    const csv = gerarCsvTransacoes(this.transacoesFiltradas());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transacoes-${this.filtroTodoPeriodo() ? 'historico' : this.filtroMes()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
