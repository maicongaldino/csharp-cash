import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BotaoComponent } from '../../../design-system/components/botao/botao.component';
import { TipoBotaoEnum } from '../../../design-system/models/enums.model';
import { obterDataRelativaISO } from '../../utils/agrupamento-dia.util';
import { obterOpcoesCategoria } from '../../utils/formatacao.util';
import { obterOpcoesPagamento } from '../../utils/opcoes-pagamento.util';
import { CampoFormularioComponent } from '../campo-formulario/campo-formulario.component';
import { CategoriaSelectComponent } from '../categoria-select/categoria-select.component';
import { IconeCategoriaComponent } from '../icone-categoria/icone-categoria.component';
import { InputDataComponent } from '../input-data/input-data.component';
import { InputMoedaComponent } from '../input-moeda/input-moeda.component';
import { PagamentoSelectComponent } from '../pagamento-select/pagamento-select.component';

export interface TransacaoFormControls {
  descricao: FormControl<string | null>;
  valor: FormControl<number | null>;
  data: FormControl<string | null>;
  categoria: FormControl<string | null>;
  metodoPagamento: FormControl<string | null>;
}

export interface CartaoFormulario {
  id: string;
  nome: string;
  arquivado?: boolean;
}

const CATEGORIAS_ATALHO = [
  'Alimentacao',
  'Transporte',
  'Lazer',
  'Saude',
  'Casa',
  'Educacao',
  'Streaming',
  'Outros',
] as const;

@Component({
  selector: 'app-formulario-transacao',
  imports: [
    ReactiveFormsModule,
    CampoFormularioComponent,
    InputMoedaComponent,
    InputDataComponent,
    CategoriaSelectComponent,
    PagamentoSelectComponent,
    IconeCategoriaComponent,
    BotaoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './formulario-transacao.component.css',
  templateUrl: './formulario-transacao.component.html',
})
export class FormularioTransacaoComponent {
  private readonly detector = inject(ChangeDetectorRef);
  private readonly destroy = inject(DestroyRef);

  readonly form = input.required<FormGroup<TransacaoFormControls>>();
  readonly cartoes = input<readonly CartaoFormulario[]>([]);
  readonly categoriasDisponiveis = input<readonly string[]>([]);
  readonly salvando = input(false);
  readonly desabilitado = input(false);
  readonly editando = input(false);
  readonly idContainer = input('formulario-transacao');
  readonly idDescricao = input('descricao-transacao');
  readonly idValor = input('valor-transacao');
  readonly idData = input('data-transacao');
  readonly idCategoria = input('transacoes-categoria-formulario');
  readonly idPagamento = input('transacoes-pagamento-formulario');
  readonly rotuloSalvar = input('Registrar gasto');
  readonly rotuloCancelar = input('Descartar');
  readonly tipoBotaoCancelar = input<TipoBotaoEnum>(TipoBotaoEnum.Texto);
  readonly classeBotaoCancelar = input('text-slate-400 hover:text-yellow-500');
  readonly permitirContinuar = input(false);
  readonly continuarLancando = input(false);
  readonly avisoSucesso = input<string | null>(null);

  readonly enviar = output<Event>();
  readonly cancelar = output<void>();
  readonly continuarAlterado = output<boolean>();

  readonly TipoBotaoEnum = TipoBotaoEnum;

  constructor() {
    effect((aoLimpar) => {
      const formulario = this.form();
      const inscricao = formulario.events
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe(() => this.detector.markForCheck());
      aoLimpar(() => inscricao.unsubscribe());
    });
  }

  get hojeISO(): string {
    return obterDataRelativaISO(0);
  }

  get ontemISO(): string {
    return obterDataRelativaISO(-1);
  }

  get dataAtual(): string {
    return this.form().controls.data.value ?? '';
  }

  get categoriaAtual(): string {
    return this.form().controls.categoria.value ?? '';
  }

  get pagamentoAtual(): string {
    return this.form().controls.metodoPagamento.value ?? '';
  }

  get chipsCategorias(): readonly { valor: string; rotulo: string }[] {
    const mapa = new Map(
      obterOpcoesCategoria(this.categoriasDisponiveis(), this.categoriaAtual).map((op) => [
        op.valor,
        op.rotulo,
      ]),
    );
    return CATEGORIAS_ATALHO.map((valor) => ({
      valor,
      rotulo: mapa.get(valor) ?? valor,
    }));
  }

  get chipsPagamentos(): readonly {
    valor: string;
    rotulo: string;
    tipo: 'dinheiro' | 'pix' | 'cartao';
  }[] {
    const opcoes = obterOpcoesPagamento(
      this.cartoes().filter((c) => !c.arquivado),
      this.pagamentoAtual,
    );
    return opcoes.map((op) => ({
      valor: op.valor,
      rotulo: op.rotulo,
      tipo: op.valor === 'DINHEIRO' ? 'dinheiro' : op.valor === 'PIX' ? 'pix' : 'cartao',
    }));
  }

  get cartoesMutaveis(): CartaoFormulario[] {
    return [...this.cartoes()];
  }

  selecionarData(iso: string): void {
    if (this.salvando() || this.desabilitado()) return;
    const controle = this.form().controls.data;
    controle.setValue(iso);
    controle.markAsDirty();
    controle.markAsTouched();
  }

  selecionarCategoria(valor: string): void {
    if (this.salvando() || this.desabilitado()) return;
    const controle = this.form().controls.categoria;
    controle.setValue(valor);
    controle.markAsDirty();
    controle.markAsTouched();
  }

  selecionarPagamento(valor: string): void {
    if (this.salvando() || this.desabilitado()) return;
    const controle = this.form().controls.metodoPagamento;
    controle.setValue(valor);
    controle.markAsDirty();
    controle.markAsTouched();
  }

  aoSubmeter(evento: Event): void {
    this.enviar.emit(evento);
  }

  aoAlternarContinuar(evento: Event): void {
    const inputEl = evento.target as HTMLInputElement;
    this.continuarAlterado.emit(inputEl.checked);
  }
}
