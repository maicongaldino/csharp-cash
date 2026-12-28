import { ValorPrivadoComponent } from '../../../shared/components/valor-privado/valor-privado.component';
import { criarRascunhoFiltros } from '../../../shared/utils/filtros.util';
import { BotaoFiltrosComponent } from '../../../design-system/components/botao-filtros/botao-filtros.component';
import { FiltroChipComponent } from '../../../design-system/components/filtro-chip/filtro-chip.component';
import { EstadoVazioComponent } from '../../../design-system/components/estado-vazio/estado-vazio.component';
import { CabecalhoPaginaComponent } from '../../../design-system/components/cabecalho-pagina/cabecalho-pagina.component';
import { AcoesFiltrosComponent } from '../../../design-system/components/acoes-filtros/acoes-filtros.component';
import { SeletorOpcoesComponent } from '../../../design-system/components/seletor-opcoes/seletor-opcoes.component';
import {
  fixoNaCompetencia,
  recorrenciaEncerrada,
  vencimentoNaCompetencia,
} from '../../../shared/utils/vigencia-fixo.util';
import {
  Component,
  computed,
  inject,
  signal,
  DestroyRef,
  ChangeDetectionStrategy,
  viewChild,
} from '@angular/core';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { DialogoConfirmacaoComponent } from '../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';
import { AvisosService } from '../../../core/services/avisos.service';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormControl } from '@angular/forms';
import { FixosService } from '../../../core/services/fixos.service';
import { TransacoesService } from '../../../core/services/transacoes.service';
import { CarteiraService } from '../../../core/services/carteira.service';
import { GastoFixo } from '../../../shared/models/gasto-fixo.model';
import {
  formatarCompetencia,
  obterAnoMesLocal,
  obterDataLocalISO,
} from '../../../shared/utils/data.util';
import { CampoFormularioComponent } from '../../../shared/components/campo-formulario/campo-formulario.component';
import { IconeCategoriaComponent } from '../../../shared/components/icone-categoria/icone-categoria.component';
import { InputMoedaComponent } from '../../../shared/components/input-moeda/input-moeda.component';
import { CategoriaSelectComponent } from '../../../shared/components/categoria-select/categoria-select.component';
import { PagamentoSelectComponent } from '../../../shared/components/pagamento-select/pagamento-select.component';
import { InputDataComponent } from '../../../shared/components/input-data/input-data.component';
import { getRotuloCategoria } from '../../../shared/utils/formatacao.util';
import { somarValores } from '../../../shared/utils/monetario.util';
import { dataCivilValida } from '../../../shared/utils/validacao-financeira.util';
import { criarFormularioFixos } from '../forms/fixos.form';
import { protegerFormularios } from '../../../core/utils/protecao-formulario.util';
import { SomenteNumerosDirective } from '../../../shared/directives/somente-numeros.directive';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import {
  MenuAcoesComponent,
  type AcaoContextual,
} from '../../../design-system/components/menu-acoes/menu-acoes.component';
import { TipoBotaoEnum } from '../../../design-system/models/enums.model';

@Component({
  selector: 'app-fixos-page',
  imports: [
    ValorPrivadoComponent,
    BotaoFiltrosComponent,
    FiltroChipComponent,
    EstadoVazioComponent,
    CabecalhoPaginaComponent,
    AcoesFiltrosComponent,
    CommonModule,
    DialogoAdaptativoComponent,
    DialogoConfirmacaoComponent,
    SeletorOpcoesComponent,
    ReactiveFormsModule,
    CampoFormularioComponent,
    IconeCategoriaComponent,
    InputMoedaComponent,
    CategoriaSelectComponent,
    PagamentoSelectComponent,
    InputDataComponent,
    SomenteNumerosDirective,
    BotaoComponent,
    MenuAcoesComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './fixos.page.component.css',
  templateUrl: './fixos.page.component.html',
})
export class FixosPageComponent {
  private readonly confirmacao = viewChild.required(DialogoConfirmacaoComponent);
  private readonly fixos = inject(FixosService);
  private readonly transacoes = inject(TransacoesService);
  private readonly carteira = inject(CarteiraService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(AvisosService);
  readonly salvando = signal(false);
  readonly removendo = signal(false);
  readonly lancando = signal(false);
  readonly pagamentoSelecionado = signal<{ fixo: GastoFixo; competencia: string } | null>(null);
  readonly dataPagamento = new FormControl<string | null>(null);
  readonly metodoPagamento = new FormControl('', { nonNullable: true });

  readonly resumoMensal = computed(() => {
    const fixos = this.fixosComStatus();
    const pagos = fixos.filter((fixo) => fixo.pagoEsteMes);
    const pendentes = fixos.filter((fixo) => !fixo.pagoEsteMes);
    const total = fixos.length;
    const percentual = total > 0 ? Math.round((pagos.length / total) * 100) : 0;
    const valorPago = pagos.length ? somarValores(pagos.map((f) => f.valor)) : 0;
    const valorPendente = pendentes.length ? somarValores(pendentes.map((f) => f.valor)) : 0;
    return {
      total,
      pagos: pagos.length,
      pendentes: pendentes.length,
      percentual,
      valorPago,
      valorPendente,
    };
  });

  readonly getRotuloCategoria = getRotuloCategoria;
  readonly formatarCompetencia = formatarCompetencia;

  definirSituacaoRapida(situacao: '' | 'pendente' | 'pago'): void {
    this.filtro.update((atual) => ({ ...atual, situacao }));
  }

  readonly fixoForm = criarFormularioFixos(this.fb);
  readonly editandoId = signal<string | null>(null);
  readonly competenciaMinimaEdicao = computed(() => {
    const atual = this.fixos.fixos().find((fixo) => fixo.id === this.editandoId());
    const mes = this.hoje().slice(0, 7);
    return atual?.vigenteDesde && atual.vigenteDesde > mes ? atual.vigenteDesde : mes;
  });
  readonly cadastroAberto = signal(false);
  readonly filtrosAbertos = signal(false);
  private readonly filtrosVazios = {
    busca: '',
    situacao: '',
    categoria: '',
    pagamento: '',
    vigencia: '',
  };
  readonly filtro = signal({ ...this.filtrosVazios });
  private readonly estadoRascunho = criarRascunhoFiltros(this.filtrosVazios);
  readonly rascunho = this.estadoRascunho.valor;
  readonly hoje = signal(obterDataLocalISO());
  private readonly condicoesFiltro = computed(() =>
    this.fixos.fixos().flatMap((f) => [f, ...(f.historico ?? [])]),
  );
  readonly categoriasFiltro = computed(() =>
    [...new Set(this.condicoesFiltro().map((f) => f.categoria))].sort(),
  );
  readonly pagamentosFiltro = computed(() =>
    [...new Set(this.condicoesFiltro().map((f) => f.metodoPagamento))].sort(),
  );
  readonly quantidadeFiltros = computed(
    () =>
      Object.values(this.filtro()).filter(Boolean).length +
      Number(this.anoMesAtual() !== obterAnoMesLocal()),
  );
  abrirFiltros(): void {
    this.mesRascunho.setValue(this.anoMesAtual());
    this.estadoRascunho.carregar(this.filtro());
    this.filtrosAbertos.set(true);
  }
  aplicarFiltros(): void {
    this.anoMesAtual.set(this.mesRascunho.value);
    this.filtro.set({ ...this.rascunho() });
    this.filtrosAbertos.set(false);
  }
  readonly opcoesFiltroCategoria = computed(() => [
    { valor: '', rotulo: 'Todos' },
    ...this.categoriasFiltro().map((valor) => ({ valor, rotulo: valor })),
  ]);

  readonly opcoesFiltroPagamento = computed(() => [
    { valor: '', rotulo: 'Todos' },
    ...this.pagamentosFiltro().map((valor) => ({ valor, rotulo: this.getNomeMetodo(valor) })),
  ]);

  alterarRascunho(
    chave: 'busca' | 'situacao' | 'categoria' | 'pagamento' | 'vigencia',
    valor: string,
  ): void {
    this.estadoRascunho.alterar(chave, valor);
  }
  limparRascunho(): void {
    this.mesRascunho.setValue(obterAnoMesLocal());
    this.estadoRascunho.limpar();
  }
  limparFiltros(): void {
    this.anoMesAtual.set(obterAnoMesLocal());
    this.filtro.set({ ...this.filtrosVazios });
  }
  readonly lista = computed(() => {
    const competencia = this.anoMesAtual();
    const filtro = this.filtro();
    const normalizar = (valor: string) =>
      valor
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .trim();
    const pagos = new Set(
      this.fixosComStatus()
        .filter((f) => f.pagoEsteMes)
        .map((f) => f.id),
    );
    return this.fixos
      .fixos()
      .map((fixo) => {
        const versao = fixoNaCompetencia(fixo, competencia);
        const exibido = versao ?? fixo;
        return {
          ...exibido,
          vigenteNoMes: !!versao,
          encerrado: recorrenciaEncerrada(fixo, this.hoje()),
          possuiHistorico: !!fixo.historico?.length,
          versaoAnterior: !!versao && versao !== fixo,
          pagoEsteMes: pagos.has(fixo.id),
          vencimento: vencimentoNaCompetencia(exibido, competencia),
        };
      })
      .filter(
        (fixo) =>
          (fixo.vigenteNoMes || filtro.vigencia === 'encerrado') &&
          (!filtro.vigencia ||
            (filtro.vigencia === 'encerrado' ? fixo.encerrado : !fixo.encerrado)) &&
          (!filtro.situacao ||
            (fixo.vigenteNoMes &&
              (filtro.situacao === 'pago' ? fixo.pagoEsteMes : !fixo.pagoEsteMes))) &&
          (!filtro.categoria || fixo.categoria === filtro.categoria) &&
          (!filtro.pagamento || fixo.metodoPagamento === filtro.pagamento) &&
          normalizar(fixo.descricao).includes(normalizar(filtro.busca)),
      )
      .sort(
        (a, b) =>
          Number(a.pagoEsteMes) - Number(b.pagoEsteMes) || a.diaVencimento - b.diaVencimento,
      );
  });

  consultarUltimaCompetencia(fixo: GastoFixo): void {
    if (!fixo.vigenteAte) return;
    this.limparFiltros();
    this.anoMesAtual.set(fixo.vigenteAte);
  }

  abrirCadastro(): void {
    if (this.ocupado() || this.cadastroAberto() || this.pagamentoSelecionado()) return;
    if (!this.editandoId()) this.fixoForm.controls.vigenteDesde.setValue(this.anoMesAtual());
    this.cadastroAberto.set(true);
  }

  fecharCadastro(): void {
    if (this.salvando()) return;
    if (this.fixoForm.dirty) {
      this.confirmacao().descartar(() => this.descartarCadastro());
      return;
    }
    this.descartarCadastro();
  }

  private descartarCadastro(): void {
    this.cancelarEdicaoFixo();
    this.cadastroAberto.set(false);
  }

  readonly anoMesAtual = signal<string>(obterAnoMesLocal());
  readonly periodoFormatado = computed(() => formatarCompetencia(this.anoMesAtual()));
  readonly mesRascunho = new FormControl(obterAnoMesLocal(), { nonNullable: true });
  readonly TipoBotaoEnum = TipoBotaoEnum;

  constructor() {
    protegerFormularios(
      [this.fixoForm, this.dataPagamento, this.metodoPagamento],
      () => this.possuiRascunho(),
      () => this.ocupado(),
    );
    const atualizarHoje = () => this.hoje.set(obterDataLocalISO());
    const intervalo = setInterval(atualizarHoje, 60_000);
    const destroy = inject(DestroyRef);
    document.addEventListener('visibilitychange', atualizarHoje);
    destroy.onDestroy(() => {
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', atualizarHoje);
    });
  }

  private ocupado(): boolean {
    return this.salvando() || this.removendo() || this.lancando();
  }

  private possuiRascunho(): boolean {
    return (
      this.fixoForm.dirty ||
      (!!this.pagamentoSelecionado() && (this.dataPagamento.dirty || this.metodoPagamento.dirty))
    );
  }

  podeSair(): boolean | Promise<boolean> {
    if (this.ocupado()) {
      this.toast.info('Aguarde a conclusão da operação antes de sair.');
      return false;
    }
    return (
      !this.possuiRascunho() ||
      this.confirmacao().pedirDescarte(
        'Há alterações não salvas nos gastos fixos. Sair e descartá-las?',
      )
    );
  }

  readonly fixosComStatus = computed(() =>
    this.fixos.comStatus(this.transacoes.transacoes(), this.anoMesAtual()),
  );

  async adicionarGastoFixo(event: Event): Promise<void> {
    event.preventDefault();
    if (this.fixoForm.invalid) {
      this.fixoForm.markAllAsTouched();
      return;
    }
    if (this.salvando() || this.removendo() || this.lancando()) return;
    const { vigenteDesde, vigenteAte } = this.fixoForm.getRawValue();
    if (vigenteDesde && vigenteAte && vigenteDesde > vigenteAte) {
      this.toast.erro('A primeira competência não pode ser posterior à última.');
      return;
    }
    if (!vigenteDesde) {
      this.toast.erro('Informe a competência inicial das condições.');
      return;
    }
    if (this.editandoId() && vigenteDesde < this.competenciaMinimaEdicao()) {
      this.toast.erro('Escolha uma competência a partir do mês atual e da última versão.');
      return;
    }
    this.salvando.set(true);
    this.fixoForm.disable({ emitEvent: false });
    try {
      const valor = this.fixoForm.getRawValue();
      const idAtual = this.editandoId();
      if (idAtual) {
        await this.fixos.atualizar(
          idAtual,
          {
            descricao: (valor.descricao ?? '').trim(),
            valor: Number(valor.valor ?? 0),
            diaVencimento: Number(valor.diaVencimento ?? 1),
            categoria: (valor.categoria ?? 'Outros').trim(),
            metodoPagamento: valor.metodoPagamento ?? 'DINHEIRO',
            vigenteAte: valor.vigenteAte ?? undefined,
          },
          vigenteDesde,
        );
        this.editandoId.set(null);
      } else {
        await this.fixos.adicionar({
          descricao: (valor.descricao ?? '').trim(),
          valor: Number(valor.valor ?? 0),
          diaVencimento: Number(valor.diaVencimento ?? 1),
          categoria: (valor.categoria ?? 'Outros').trim(),
          metodoPagamento: valor.metodoPagamento ?? 'DINHEIRO',
          vigenteAte: valor.vigenteAte ?? undefined,
          vigenteDesde: valor.vigenteDesde ?? undefined,
        });
      }
      this.cadastroAberto.set(false);
      this.toast.sucesso(idAtual ? 'Gasto fixo atualizado!' : 'Gasto fixo cadastrado!');
      this.fixoForm.reset({
        descricao: '',
        valor: null,
        diaVencimento: 1,
        categoria: 'Outros',
        metodoPagamento: 'DINHEIRO',
        vigenteAte: null,
        vigenteDesde: null,
      });
    } catch {
      this.toast.erro('Não foi possível salvar. Seus dados continuam no formulário.');
    } finally {
      this.fixoForm.enable({ emitEvent: false });
      this.salvando.set(false);
    }
  }

  acoesFixo(possuiHistorico: boolean, versaoAnterior: boolean): readonly AcaoContextual[] {
    const acoes: AcaoContextual[] = [
      { id: 'editar', rotulo: versaoAnterior ? 'Editar condições atuais' : 'Editar' },
    ];
    if (!possuiHistorico) acoes.push({ id: 'excluir', rotulo: 'Excluir', perigo: true });
    return acoes;
  }

  executarAcaoFixo(acao: string, fixo: GastoFixo): void {
    if (acao === 'editar') this.iniciarEdicaoFixo(fixo);
    if (acao === 'excluir') this.removerGastoFixo(fixo.id);
  }

  removerGastoFixo(id: string): void {
    if (this.removendo() || this.salvando() || this.lancando()) return;
    if (this.fixos.fixos().find((fixo) => fixo.id === id)?.historico?.length) {
      this.toast.erro('Encerre a recorrência para preservar as versões anteriores.');
      return;
    }
    this.confirmacao().abrir({
      titulo: 'Excluir este gasto fixo?',
      descricao: 'Os lançamentos já registrados serão mantidos.',
      acao: 'Excluir gasto fixo',
      destrutiva: true,
      executar: () => this.confirmarExclusao(id),
    });
  }

  private async confirmarExclusao(id: string): Promise<void> {
    if (this.removendo() || this.salvando() || this.lancando()) return;
    this.removendo.set(true);
    try {
      await this.fixos.remover(id);
      if (this.editandoId() === id) {
        this.editandoId.set(null);
        this.fixoForm.reset({
          descricao: '',
          valor: null,
          diaVencimento: 1,
          categoria: 'Outros',
          metodoPagamento: 'DINHEIRO',
          vigenteAte: null,
          vigenteDesde: null,
        });
      }
      this.toast.sucesso('Gasto fixo excluído.');
    } catch {
      this.toast.erro('Não foi possível concluir a operação. Tente novamente.');
    } finally {
      this.removendo.set(false);
    }
  }

  abrirPagamento(fixo: GastoFixo): void {
    if (this.ocupado() || this.pagamentoSelecionado() || this.cadastroAberto()) return;
    if (!this.fixosComStatus().some((item) => item.id === fixo.id && !item.pagoEsteMes)) return;
    this.metodoPagamento.reset(fixo.metodoPagamento);
    this.dataPagamento.reset(obterDataLocalISO());
    this.pagamentoSelecionado.set({ fixo, competencia: this.anoMesAtual() });
  }

  fecharPagamento(): void {
    if (this.lancando()) return;
    if (this.dataPagamento.dirty || this.metodoPagamento.dirty) {
      this.confirmacao().descartar(() => this.descartarPagamento());
      return;
    }
    this.descartarPagamento();
  }

  private descartarPagamento(): void {
    this.pagamentoSelecionado.set(null);
    this.dataPagamento.reset(null);
    this.metodoPagamento.reset('');
  }

  async confirmarPagamento(event: Event): Promise<void> {
    event.preventDefault();
    const selecionado = this.pagamentoSelecionado();
    if (!selecionado || this.lancando() || this.salvando() || this.removendo()) return;
    const { fixo, competencia } = selecionado;
    const data = this.dataPagamento.value;
    const metodo = this.metodoPagamento.value;
    if (!this.carteira.metodoDisponivel(metodo)) {
      this.toast.erro('Selecione uma forma de pagamento disponível.');
      return;
    }
    if (!data || !dataCivilValida(data) || data > obterDataLocalISO()) {
      this.toast.erro('Informe uma data de pagamento válida, até hoje.');
      return;
    }
    if (
      !this.fixos
        .comStatus(this.transacoes.transacoes(), competencia)
        .some((item) => item.id === fixo.id && !item.pagoEsteMes)
    ) {
      this.toast.erro('Esta competência não está disponível para pagamento.');
      return;
    }
    this.lancando.set(true);
    this.dataPagamento.disable({ emitEvent: false });
    this.metodoPagamento.disable({ emitEvent: false });
    try {
      await this.transacoes.adicionar({
        descricao: fixo.descricao,
        valor: fixo.valor,
        data,
        categoria: fixo.categoria,
        metodoPagamento: metodo,
        origemFixoId: fixo.id,
        competenciaFixo: competencia,
      });
      this.descartarPagamento();
      this.toast.sucesso('Pagamento registrado! O histórico foi atualizado.');
    } catch {
      this.toast.erro('Não foi possível concluir a operação. Tente novamente.');
    } finally {
      this.dataPagamento.enable({ emitEvent: false });
      this.metodoPagamento.enable({ emitEvent: false });
      this.lancando.set(false);
    }
  }

  cartoes() {
    return this.carteira.cartoes();
  }

  getNomeMetodo(m: string) {
    return this.carteira.getNomeMetodo(m);
  }

  totalFixos() {
    return this.fixos.totalNoMes(this.anoMesAtual());
  }

  iniciarEdicaoFixo(fixo: GastoFixo) {
    if (this.salvando() || this.removendo() || this.lancando()) return;
    if (this.fixoForm.dirty) {
      this.confirmacao().descartar(
        () => this.editarFixo(fixo.id),
        'O rascunho atual será perdido ao editar outro gasto fixo.',
      );
      return;
    }
    this.editarFixo(fixo.id);
  }

  private editarFixo(id: string): void {
    const atual = this.fixos.fixos().find((registro) => registro.id === id);
    if (!atual) return;
    this.fixoForm.markAsPristine();
    this.fixoForm.markAsUntouched();
    this.editandoId.set(atual.id);
    this.cadastroAberto.set(true);
    const inicio = this.competenciaMinimaEdicao();
    this.fixoForm.patchValue({
      descricao: atual.descricao,
      valor: atual.valor,
      diaVencimento: atual.diaVencimento,
      categoria: atual.categoria,
      metodoPagamento: atual.metodoPagamento,
      vigenteAte: atual.vigenteAte && atual.vigenteAte >= inicio ? atual.vigenteAte : null,
      vigenteDesde: inicio,
    });
  }

  cancelarEdicaoFixo() {
    if (this.salvando() || this.removendo() || this.lancando()) return;
    this.editandoId.set(null);
    this.fixoForm.reset({
      descricao: '',
      valor: null,
      diaVencimento: 1,
      categoria: 'Outros',
      metodoPagamento: 'DINHEIRO',
      vigenteAte: null,
      vigenteDesde: null,
    });
  }
}
