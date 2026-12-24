import { PrivacidadeService } from '../../privacidade/privacidade.service';
import {
  Component,
  forwardRef,
  Input,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  inject,
} from '@angular/core';

import { ControlValueAccessor, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { paraReais } from '../../utils/monetario.util';
import { SomenteNumerosDirective } from '../../directives/somente-numeros.directive';
import { CampoFormularioComponent } from '../campo-formulario/campo-formulario.component';

@Component({
  selector: 'app-input-moeda',
  imports: [ReactiveFormsModule, SomenteNumerosDirective],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => InputMoedaComponent),
      multi: true,
    },
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './input-moeda.component.html',
})
export class InputMoedaComponent implements ControlValueAccessor {
  readonly privacidade = inject(PrivacidadeService);
  private readonly detector = inject(ChangeDetectorRef);
  readonly campo = inject(CampoFormularioComponent, { optional: true });
  @Input() id = '';
  @Input() destaque = false;
  @Input() placeholder = '';
  exibicao = '';
  disabled = false;

  private onChange?: (value: number | null) => void;
  private onTouched?: () => void;

  writeValue(obj: number | null): void {
    const numero = obj != null ? Number(obj) : null;
    this.exibicao =
      numero != null
        ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(numero)
        : '';
    this.detector.markForCheck();
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
    this.detector.markForCheck();
  }

  handleInput(event: Event) {
    if (event instanceof InputEvent && event.isComposing) return;
    const input = event.target as HTMLInputElement;
    const digitos = (input.value || '').replace(/\D+/g, '');
    if (!digitos) {
      this.exibicao = '';
      this.onChange?.(null);
      return;
    }

    try {
      const valor = paraReais(Number(digitos));
      this.exibicao = new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
      }).format(valor);
      this.onChange?.(valor);
    } catch {
      // Preserva os dígitos; o formulário rejeita o valor antes da gravação.
      this.exibicao = digitos;
      this.onChange?.(Number.POSITIVE_INFINITY);
    }
  }

  handleBlur() {
    this.onTouched?.();
  }
}
