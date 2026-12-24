import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-sugestao-simulador',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './sugestao-simulador.component.css',
  template: `
    <div>
      <span>{{ titulo() }}</span>
      <p><ng-content /></p>
    </div>
    <button
      type="button"
      (click)="aplicar.emit()"
    >
      {{ acao() }}
    </button>
  `,
})
export class SugestaoSimuladorComponent {
  readonly titulo = input.required<string>();
  readonly acao = input.required<string>();
  readonly aplicar = output<void>();
}
