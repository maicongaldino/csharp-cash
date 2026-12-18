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

import { AbstractControl, ReactiveFormsModule } from '@angular/forms';

@Component({
  selector: 'app-mensagem-erro',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mensagem-erro.component.html',
})
export class MensagemErroComponent implements DoCheck, OnDestroy {
  private readonly detector = inject(ChangeDetectorRef);
  private controleObservado: AbstractControl | null = null;
  private inscricao?: Subscription;

  @Input() control: AbstractControl | null = null;
  @Input() mensagens?: Record<string, string>;
  readonly padraoMensagens: Record<string, string> = {
    required: 'Campo obrigatório',
    minlength: 'Tamanho mínimo não atendido',
    min: 'Valor abaixo do mínimo',
    max: 'Valor acima do máximo',
    maxlength: 'Use até 500 caracteres',
    textoInvalido: 'Texto inválido',
    valorMonetario: 'Informe um valor monetário válido dentro do limite permitido',
    dataCivil: 'Informe uma data válida',
    competencia: 'Informe um mês e ano válidos',
    diaVencimento: 'Informe um dia inteiro entre 1 e 31',
    percentual: 'Informe um percentual entre 0 e 100',
  };

  obterMensagemErro(): string | null {
    if (!this.control || !this.control.touched) return null;
    const errors = this.control.errors;
    if (!errors) return null;
    const tabela = { ...this.padraoMensagens, ...this.mensagens };
    for (const k of Object.keys(errors)) {
      const mensagem = tabela[k];
      if (mensagem) return mensagem;
    }
    return null;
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
