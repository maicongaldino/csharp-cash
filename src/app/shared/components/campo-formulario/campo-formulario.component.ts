import {
  Component,
  Input,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  DoCheck,
  OnDestroy,
  inject,
} from '@angular/core';
import { Subscription } from 'rxjs';

import { AbstractControl, ControlContainer, ReactiveFormsModule } from '@angular/forms';
import { MensagemErroComponent } from '../mensagem-erro/mensagem-erro.component';

@Component({
  selector: 'app-campo-formulario',
  imports: [ReactiveFormsModule, MensagemErroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campo-formulario.component.html',
})
export class CampoFormularioComponent implements DoCheck, OnDestroy {
  private readonly detector = inject(ChangeDetectorRef);
  private controleObservado: AbstractControl | null = null;
  private inscricao?: Subscription;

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

  get descricaoControle(): string | null {
    if (!this.idInput) return null;
    const erro = this.idInput + '-erro';
    return this.dica ? erro + ' ' + this.idInput + '-dica' : erro;
  }

  ngDoCheck(): void {
    const controle = this.control;
    if (controle === this.controleObservado) return;
    this.inscricao?.unsubscribe();
    this.controleObservado = controle;
    this.inscricao = controle?.events.subscribe(() => this.detector.markForCheck());
  }

  ngOnDestroy(): void {
    this.inscricao?.unsubscribe();
  }
}
