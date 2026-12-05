import {
  Component,
  EventEmitter,
  Input,
  Output,
  forwardRef,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
} from '@angular/core';

import { NG_VALUE_ACCESSOR, ControlValueAccessor } from '@angular/forms';
import {
  OpcaoSeletor,
  SeletorOpcoesComponent,
} from '../../../design-system/components/seletor-opcoes/seletor-opcoes.component';

@Component({
  selector: 'app-pagamento-select',
  imports: [SeletorOpcoesComponent],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => PagamentoSelectComponent),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pagamento-select.component.html',
})
export class PagamentoSelectComponent implements ControlValueAccessor {
  private readonly detector = inject(ChangeDetectorRef);
  id = 'pay-' + Math.random().toString(36).slice(2, 9);
  @Input() cartoes: { id: string; nome: string }[] = [];
  @Input() valor: 'DINHEIRO' | 'PIX' | string = 'DINHEIRO';
  @Output() valorChange = new EventEmitter<'DINHEIRO' | 'PIX' | string>();
  @Input() obrigatorio = false;
  @Input() tocado = false;

  opcoes: ('DINHEIRO' | 'PIX')[] = ['DINHEIRO', 'PIX'];

  get opcoesSeletor(): OpcaoSeletor[] {
    const opcoes = [
      { valor: 'DINHEIRO', rotulo: 'Dinheiro' },
      { valor: 'PIX', rotulo: 'Pix' },
      ...this.cartoes.map((cartao) => ({ valor: cartao.id, rotulo: cartao.nome })),
    ];
    if (this.valor && !opcoes.some((opcao) => opcao.valor === this.valor)) {
      opcoes.push({ valor: this.valor, rotulo: 'Pagamento não disponível' });
    }
    return opcoes;
  }

  alterarValor(v: string) {
    this.valor = v;
    this.valorChange.emit(v);
    this._aoMudar?.(v);
  }

  private _aoMudar?: (valor: string) => void;
  private _aoTocar?: () => void;
  desabilitado = false;
  writeValue(obj: string): void {
    this.valor = obj ?? 'DINHEIRO';
    this.detector.markForCheck();
  }
  registerOnChange(fn: (valor: string) => void): void {
    this._aoMudar = fn;
  }
  registerOnTouched(fn: () => void): void {
    this._aoTocar = fn;
  }
  setDisabledState?(isDisabled: boolean): void {
    this.desabilitado = isDisabled;
    this.detector.markForCheck();
  }
  marcarTocado() {
    this._aoTocar?.();
  }
}
