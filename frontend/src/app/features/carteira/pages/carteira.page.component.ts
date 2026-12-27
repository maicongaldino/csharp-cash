import { ValorPrivadoComponent } from '../../../shared/components/valor-privado/valor-privado.component';
import { IconeCategoriaComponent } from '../../../shared/components/icone-categoria/icone-categoria.component';
import { criarRascunhoFiltros } from '../../../shared/utils/filtros.util';
import { PainelComponent } from '../../../design-system/components/painel/painel.component';
import { BotaoFiltrosComponent } from '../../../design-system/components/botao-filtros/botao-filtros.component';
import { FiltroChipComponent } from '../../../design-system/components/filtro-chip/filtro-chip.component';
import { EstadoVazioComponent } from '../../../design-system/components/estado-vazio/estado-vazio.component';
import { CabecalhoPaginaComponent } from '../../../design-system/components/cabecalho-pagina/cabecalho-pagina.component';
import { IndicadorResumoComponent } from '../../../design-system/components/indicador-resumo/indicador-resumo.component';
import { AcoesFiltrosComponent } from '../../../design-system/components/acoes-filtros/acoes-filtros.component';
import { SeletorOpcoesComponent } from '../../../design-system/components/seletor-opcoes/seletor-opcoes.component';
import { filtrarTransacoes } from '../../../shared/utils/analise-transacoes.util';
import { InputDataComponent } from '../../../shared/components/input-data/input-data.component';
import { DialogoAdaptativoComponent } from '../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { DialogoConfirmacaoComponent } from '../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';
import {
  Component,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
  viewChild,
} from '@angular/core';
import { AvisosService } from '../../../core/services/avisos.service';
import { RouterModule } from '@angular/router';
import { TransacoesService } from '../../../core/services/transacoes.service';
import {
  obterTransacoesRecentes,
  resolverCartaoSelecionado,
} from '../../../shared/utils/analise-transacoes.util';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { CarteiraService } from '../../../core/services/carteira.service';
import { CampoFormularioComponent } from '../../../shared/components/campo-formulario/campo-formulario.component';
import { InputMoedaComponent } from '../../../shared/components/input-moeda/input-moeda.component';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { TipoBotaoEnum } from '../../../design-system/models/enums.model';
import { Cartao } from '../../../shared/models/cartao.model';
import { somarValores } from '../../../shared/utils/monetario.util';
import { criarFormularioCartao } from '../forms/carteira.form';
import { protegerFormularios } from '../../../core/utils/protecao-formulario.util';

@Component({
  selector: 'app-carteira-page',
  imports: [
    ValorPrivadoComponent,
    IconeCategoriaComponent,
    BotaoFiltrosComponent,
    FiltroChipComponent,
    EstadoVazioComponent,
    CabecalhoPaginaComponent,
    IndicadorResumoComponent,
    PainelComponent,
    AcoesFiltrosComponent,
    DialogoAdaptativoComponent,
    DialogoConfirmacaoComponent,
    SeletorOpcoesComponent,
    InputDataComponent,
    CommonModule,
    RouterModule,
    ReactiveFormsModule,
    CampoFormularioComponent,
    InputMoedaComponent,
    BotaoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './carteira.page.component.html',
  styleUrl: './carteira.page.component.css',
})
export class CarteiraPageComponent {
  private readonly confirmacao = viewChild.required(DialogoConfirmacaoComponent);
  private readonly carteira = inject(CarteiraService);
  private readonly transacoes = inject(TransacoesService);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(AvisosService);
  readonly salvando = signal(false);
  readonly removendo = signal(false);

  readonly mostrarFormCartao = signal(false);
  readonly cartaoForm = criarFormularioCartao(this.fb);
  readonly TipoBotaoEnum = TipoBotaoEnum;
  readonly editandoId = signal<string | null>(null);

  readonly cartaoId = signal<string | null>(null);
  readonly filtrosAbertos = signal(false);
  private readonly filtrosVazios = { mes: '', categoria: '', tipo: '', busca: '' };
  readonly filtro = signal({ ...this.filtrosVazios });
  private readonly estadoRascunho = criarRascunhoFiltros(this.filtrosVazios);
  readonly rascunho = this.estadoRascunho.valor;
  readonly mesRascunho = this.fb.control<string | null>(null);
  readonly categoriasFiltro = computed(() =>
    [
      ...new Set(
        this.transacoes
          .transacoes()
          .filter((t) => t.metodoPagamento === this.cartaoSelecionado()?.id)
          .map((t) => t.categoria),
      ),
    ].sort(),
  );
  readonly quantidadeFiltros = computed(() => Object.values(this.filtro()).filter(Boolean).length);
  abrirFiltros(): void {
    this.estadoRascunho.carregar(this.filtro());
    this.mesRascunho.setValue(this.filtro().mes || null);
    this.filtrosAbertos.set(true);
  }
  aplicarFiltros(): void {
    this.filtro.set({ ...this.rascunho(), mes: this.mesRascunho.value ?? '' });
    this.filtrosAbertos.set(false);
  }
  readonly opcoesFiltroCategoria = computed(() => [
    { valor: '', rotulo: 'Todos' },
    ...this.categoriasFiltro().map((valor) => ({ valor, rotulo: valor })),
  ]);

  alterarRascunho(chave: 'categoria' | 'tipo' | 'busca', valor: string): void {
    this.estadoRascunho.alterar(chave, valor);
  }
  limparRascunho(): void {
    this.estadoRascunho.limpar();
    this.mesRascunho.setValue(null);
  }
  limparFiltros(): void {
    this.filtro.set({ ...this.filtrosVazios });
  }
  readonly parametrosHistorico = computed(() => ({
    periodo: this.filtro().mes || 'historico',
    pagamento: this.cartaoSelecionado()?.id,
    categoria: this.filtro().categoria,
    tipo: this.filtro().tipo,
    busca: this.filtro().busca,
  }));

  readonly cartaoSelecionado = computed(() =>
    resolverCartaoSelecionado(this.carteira.cartoes(), this.cartaoId()),
  );
  readonly posicaoCartao = computed(() =>
    this.carteira.cartoes().findIndex((cartao) => cartao.id === this.cartaoSelecionado()?.id),
  );
  readonly transacoesVinculadas = computed(() => {
    const id = this.cartaoSelecionado()?.id;
    const filtro = this.filtro();
    return id
      ? filtrarTransacoes(this.transacoes.transacoes(), {
          mes: filtro.mes || null,
          pagamento: id,
          categoria: filtro.categoria || null,
          busca: filtro.busca,
          tipo: filtro.tipo === 'despesa' || filtro.tipo === 'receita' ? filtro.tipo : null,
        })
      : [];
  });
  readonly recentes = computed(() => obterTransacoesRecentes(this.transacoesVinculadas()));
  readonly despesasCartao = computed(() =>
    somarValores(
      this.transacoesVinculadas()
        .filter((t) => t.tipo === 'despesa')
        .map((t) => t.valor),
    ),
  );
  private inicioToque: { x: number; y: number } | null = null;
  readonly direcaoCartao = signal(1);

  selecionarCartao(id: string): void {
    const atual = this.posicaoCartao();
    const proximo = this.carteira.cartoes().findIndex((cartao) => cartao.id === id);
    if (proximo < 0 || proximo === atual) return;
    this.direcaoCartao.set(proximo > atual ? 1 : -1);
    this.cartaoId.set(id);
  }

  navegarCartao(direcao: number): void {
    const cartao = this.carteira.cartoes()[this.posicaoCartao() + direcao];
    if (cartao) this.selecionarCartao(cartao.id);
  }

  navegarComTeclado(evento: KeyboardEvent): void {
    if (evento.key !== 'ArrowLeft' && evento.key !== 'ArrowRight') return;
    evento.preventDefault();
    this.navegarCartao(evento.key === 'ArrowLeft' ? -1 : 1);
    const grupo = (evento.target as HTMLElement).closest('[role=group]');
    const botoes = grupo?.querySelectorAll<HTMLButtonElement>('button');
    botoes?.[this.posicaoCartao()]?.focus();
  }

  iniciarToque(evento: TouchEvent): void {
    const toque = evento.touches[0];
    this.inicioToque = toque ? { x: toque.clientX, y: toque.clientY } : null;
  }

  finalizarToque(evento: TouchEvent): void {
    const inicio = this.inicioToque;
    this.inicioToque = null;
    const toque = evento.changedTouches[0];
    if (!inicio || !toque) return;
    const dx = toque.clientX - inicio.x;
    const dy = toque.clientY - inicio.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      this.navegarCartao(dx < 0 ? 1 : -1);
    }
  }

  cancelarToque(): void {
    this.inicioToque = null;
  }

  corVisual(cor: string): string {
    return /^#[0-9a-f]{6}$/i.test(cor) ? cor : '#a855f7';
  }

  readonly quantidadeAtivos = computed(() => this.carteira.cartoesAtivos().length);
  readonly limiteTotal = computed(() =>
    somarValores(this.carteira.cartoesAtivos().map((cartao) => cartao.limite ?? 0)),
  );

  constructor() {
    protegerFormularios(
      [this.cartaoForm],
      () => this.cartaoForm.dirty,
      () => this.salvando() || this.removendo(),
    );
  }

  podeSair(): boolean | Promise<boolean> {
    if (this.salvando() || this.removendo()) {
      this.toast.info('Aguarde a conclusão da operação antes de sair.');
      return false;
    }
    return (
      !this.cartaoForm.dirty ||
      this.confirmacao().pedirDescarte('Há alterações não salvas no cartão. Sair e descartá-las?')
    );
  }

  abrirNovoCartao(): void {
    if (this.salvando() || this.removendo()) return;
    if (this.cartaoForm.dirty) {
      this.confirmacao().descartar(() => this.prepararNovoCartao());
      return;
    }
    this.prepararNovoCartao();
  }

  private prepararNovoCartao(): void {
    this.editandoId.set(null);
    this.cartaoForm.reset({ nome: '', limite: null, cor: '#a855f7' });
    this.mostrarFormCartao.set(true);
  }

  cartoes() {
    return this.carteira.cartoes();
  }

  async salvarCartao(): Promise<void> {
    if (this.cartaoForm.invalid) {
      this.cartaoForm.markAllAsTouched();
      return;
    }
    if (this.salvando() || this.removendo()) return;
    this.salvando.set(true);
    this.cartaoForm.disable({ emitEvent: false });
    try {
      const valor = this.cartaoForm.getRawValue();
      const idAtual = this.editandoId();
      if (idAtual) {
        await this.carteira.atualizar(idAtual, {
          nome: (valor.nome ?? '').trim(),
          limite: valor.limite == null ? undefined : Number(valor.limite),
          cor: valor.cor ?? '#a855f7',
        });
        this.editandoId.set(null);
      } else {
        await this.carteira.adicionar({
          nome: (valor.nome ?? '').trim(),
          limite: valor.limite == null ? undefined : Number(valor.limite),
          cor: valor.cor ?? '#a855f7',
        });
        this.cartaoId.set(this.carteira.cartoes()[0]?.id ?? null);
      }
      this.cartaoForm.reset({ nome: '', limite: null, cor: '#a855f7' });
      this.mostrarFormCartao.set(false);
      this.toast.sucesso(idAtual ? 'Cartão atualizado!' : 'Cartão cadastrado!');
    } catch {
      this.toast.erro('Não foi possível salvar. Seus dados continuam no formulário.');
    } finally {
      this.cartaoForm.enable({ emitEvent: false });
      this.salvando.set(false);
    }
  }

  alterarArquivamento(cartao: Cartao): void {
    if (this.removendo() || this.salvando()) return;
    const arquivar = !cartao.arquivado;
    this.confirmacao().abrir({
      titulo: arquivar ? 'Arquivar este cartão?' : 'Reativar este cartão?',
      descricao: arquivar
        ? 'O histórico será preservado. Para novos pagamentos de gastos fixos, escolha outra forma de pagamento.'
        : 'O cartão voltará a aparecer nas opções de pagamento.',
      acao: arquivar ? 'Arquivar cartão' : 'Reativar cartão',
      destrutiva: false,
      executar: () => this.confirmarArquivamento(cartao.id, arquivar),
    });
  }

  private async confirmarArquivamento(id: string, arquivado: boolean): Promise<void> {
    if (this.removendo() || this.salvando()) return;
    this.removendo.set(true);
    try {
      await this.carteira.definirArquivamento(id, arquivado);
      if (this.editandoId() === id) {
        this.editandoId.set(null);
        this.cartaoForm.reset({ nome: '', limite: null, cor: '#a855f7' });
        this.mostrarFormCartao.set(false);
      }
      this.toast.sucesso(
        arquivado ? 'Cartão arquivado. Histórico preservado.' : 'Cartão reativado.',
      );
    } catch {
      this.toast.erro('Não foi possível concluir a operação. Tente novamente.');
    } finally {
      this.removendo.set(false);
    }
  }

  iniciarEdicaoCartao(cartao: Cartao): void {
    if (this.salvando() || this.removendo()) return;
    if (this.cartaoForm.dirty) {
      this.confirmacao().descartar(
        () => this.editarCartao(cartao.id),
        'O rascunho atual será perdido ao editar outro cartão.',
      );
      return;
    }
    this.editarCartao(cartao.id);
  }

  private editarCartao(id: string): void {
    const cartao = this.carteira.cartoes().find((item) => item.id === id);
    if (!cartao) return;
    this.cartaoForm.markAsPristine();
    this.cartaoForm.markAsUntouched();
    this.editandoId.set(cartao.id);
    this.mostrarFormCartao.set(true);
    this.cartaoForm.patchValue({
      nome: cartao.nome,
      limite: cartao.limite ?? null,
      cor: cartao.cor,
    });
  }

  cancelarEdicaoCartao(): void {
    if (this.salvando() || this.removendo()) return;
    if (this.cartaoForm.dirty) {
      this.confirmacao().descartar(() => this.descartarEdicao());
      return;
    }
    this.descartarEdicao();
  }

  private descartarEdicao(): void {
    this.editandoId.set(null);
    this.cartaoForm.reset({ nome: '', limite: null, cor: '#a855f7' });
    this.mostrarFormCartao.set(false);
  }
}
