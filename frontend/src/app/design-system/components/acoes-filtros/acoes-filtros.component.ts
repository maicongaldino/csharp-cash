import { ChangeDetectionStrategy, Component, output } from '@angular/core';

/** Rodapé comum: editar o rascunho e aplicar são ações distintas. */
@Component({
  selector: 'app-acoes-filtros',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'cash-filtros-acoes' },
  template: `
    <button
      type="button"
      class="cash-acao-secundaria"
      (click)="limpar.emit()"
    >
      Limpar
    </button>
    <button
      type="button"
      class="cash-acao-principal"
      (click)="aplicar.emit()"
    >
      Aplicar filtros
    </button>
  `,
})
export class AcoesFiltrosComponent {
  readonly limpar = output<void>();
  readonly aplicar = output<void>();
}
