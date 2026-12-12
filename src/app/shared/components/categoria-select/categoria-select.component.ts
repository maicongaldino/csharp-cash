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
import { obterOpcoesCategoria } from '../../utils/formatacao.util';
import {
  OpcaoSeletor,
  SeletorOpcoesComponent,
} from '../../../design-system/components/seletor-opcoes/seletor-opcoes.component';

import { CampoFormularioComponent } from '../campo-formulario/campo-formulario.component';

@Component({
  selector: 'app-categoria-select',
  imports: [SeletorOpcoesComponent],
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
  readonly campo = inject(CampoFormularioComponent, { optional: true });
  id = 'cat-' + Math.random().toString(36).slice(2, 9);
  @Input() valor = '';
  @Output() valorChange = new EventEmitter<string>();
  @Input() obrigatorio = false;
  @Input() tocado = false;

  @Input() categoriasDisponiveis: readonly string[] = [];

  get opcoesSeletor(): OpcaoSeletor[] {
    return obterOpcoesCategoria(this.categoriasDisponiveis, this.valor);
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
