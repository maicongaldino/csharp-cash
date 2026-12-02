import { Component, Input, ChangeDetectionStrategy } from '@angular/core';

import { ControlContainer, ReactiveFormsModule } from '@angular/forms';
import { MensagemErroComponent } from '../mensagem-erro/mensagem-erro.component';

@Component({
  selector: 'app-campo-formulario',
  imports: [ReactiveFormsModule, MensagemErroComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './campo-formulario.component.html',
})
export class CampoFormularioComponent {
  @Input() rotulo = '';
  @Input() nomeControle = '';
  @Input() idInput = '';
  @Input() dica = '';
  @Input() obrigatorio = false;
  @Input() mensagensErro?: Record<string, string>;

  constructor(private container: ControlContainer) {}

  get control() {
    return this.container.control?.get(this.nomeControle) ?? null;
  }
}
