import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-modo-periodo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'cash-modo-periodo', role: 'group', 'aria-label': 'Período' },
  template: `
    <button
      type="button"
      [attr.aria-pressed]="!historico()"
      (click)="alterado.emit(false)"
    >
      Por mês
    </button>
    <button
      type="button"
      [attr.aria-pressed]="historico()"
      (click)="alterado.emit(true)"
    >
      Histórico
    </button>
  `,
})
export class ModoPeriodoComponent {
  readonly historico = input(false);
  readonly alterado = output<boolean>();
}
