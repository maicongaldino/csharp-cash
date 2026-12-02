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

import { FormsModule, NG_VALUE_ACCESSOR, ControlValueAccessor } from '@angular/forms';

@Component({
  selector: 'app-categoria-select',
  imports: [FormsModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CategoriaSelectComponent),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './categoria-select.component.html',
})
export class CategoriaSelectComponent implements ControlValueAccessor {
  private readonly detector = inject(ChangeDetectorRef);
  id = 'cat-' + Math.random().toString(36).slice(2, 9);
  @Input() valor = '';
  @Output() valorChange = new EventEmitter<string>();
  @Input() obrigatorio = false;
  @Input() tocado = false;

  categorias = [
    { value: 'Alimentacao', label: '🍔 Alimentação' },
    { value: 'Transporte', label: '🚗 Transporte' },
    { value: 'Lazer', label: '🎉 Lazer' },
    { value: 'Saude', label: '💊 Saúde' },
    { value: 'Casa', label: '🏠 Casa' },
    { value: 'Educacao', label: '🎓 Educação' },
    { value: 'Streaming', label: '📺 Streaming' },
  ];

  alterarValor(v: string) {
    this.valor = v;
    this.valorChange.emit(v);
    this._aoMudar?.(v);
  }

  private _aoMudar?: (valor: string) => void;
  private _aoTocar?: () => void;
  desabilitado = false;
  writeValue(obj: string): void {
    this.valor = obj ?? '';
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
