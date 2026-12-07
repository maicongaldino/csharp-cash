import { obterDataLocalISO } from '../../../../shared/utils/data.util';
import {
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
  OnInit,
  DestroyRef,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  viewChild,
} from '@angular/core';

import { DialogoAdaptativoComponent } from '../../../../design-system/components/dialogo-adaptativo/dialogo-adaptativo.component';
import { DialogoConfirmacaoComponent } from '../../../../design-system/components/dialogo-confirmacao/dialogo-confirmacao.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { CategoriaSelectComponent } from '../../../../shared/components/categoria-select/categoria-select.component';
import { PagamentoSelectComponent } from '../../../../shared/components/pagamento-select/pagamento-select.component';
import { CampoFormularioComponent } from '../../../../shared/components/campo-formulario/campo-formulario.component';
import { InputMoedaComponent } from '../../../../shared/components/input-moeda/input-moeda.component';
import { InputDataComponent } from '../../../../shared/components/input-data/input-data.component';
import { BotaoComponent } from '../../../../design-system/components/botao/botao.component';
import type { criarFormularioNovoGasto } from '../../forms/novo-gasto.form';
import { NovoGastoPayload } from '../../models/novo-gasto-payload.model';
import { CarteiraService } from '../../../../core/services/carteira.service';
import { TipoBotaoEnum } from '../../../../design-system/models/enums.model';

@Component({
  selector: 'app-novo-gasto-modal',
  imports: [
    DialogoAdaptativoComponent,
    DialogoConfirmacaoComponent,
    ReactiveFormsModule,
    CategoriaSelectComponent,
    PagamentoSelectComponent,
    CampoFormularioComponent,
    InputMoedaComponent,
    InputDataComponent,
    BotaoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './novo-gasto-modal.component.html',
})
export class NovoGastoModalComponent implements OnInit {
  private readonly confirmacao = viewChild.required(DialogoConfirmacaoComponent);
  private readonly detector = inject(ChangeDetectorRef);
  private readonly destroy = inject(DestroyRef);
  private readonly carteira = inject(CarteiraService);

  @Input() open = false;
  @Input() salvando = false;
  @Input() categorias: string[] = [];
  @Input({ required: true }) form!: ReturnType<typeof criarFormularioNovoGasto>;
  @Output() closed = new EventEmitter<void>();
  @Output() saved = new EventEmitter<NovoGastoPayload>();

  idDescricao = 'desc-' + Math.random().toString(36).slice(2, 9);
  idValor = 'val-' + Math.random().toString(36).slice(2, 9);
  idData = 'date-' + Math.random().toString(36).slice(2, 9);
  readonly TipoBotaoEnum = TipoBotaoEnum;

  ngOnInit(): void {
    this.form.events
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.detector.markForCheck());
  }

  get cartoes() {
    return this.carteira.cartoes();
  }

  fechar() {
    if (this.salvando) return;
    if (this.form.dirty) {
      this.confirmacao().descartar(() => this.fecharModal());
      return;
    }
    this.fecharModal();
  }

  private fecharModal(): void {
    this.closed.emit();
  }

  salvar() {
    if (this.salvando || this.form.disabled || this.form.pending) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { descricao, valor, data, categoria, metodoPagamento } = this.form.getRawValue();
    this.saved.emit({
      descricao: (descricao ?? '').trim(),
      valor: Number(valor ?? 0),
      data: data ?? obterDataLocalISO(),
      categoria: (categoria ?? 'Geral').trim(),
      metodoPagamento: metodoPagamento ?? 'DINHEIRO',
    });
  }
}
