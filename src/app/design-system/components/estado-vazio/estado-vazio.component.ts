import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Conteúdo e ações são definidos pela feature; a apresentação é compartilhada. */
@Component({
  selector: 'app-estado-vazio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'cash-estado-vazio' },
  template: `
    <svg
      class="cash-estado-vazio-icone"
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M4 4h16v16H4zM8 12h8M12 8v8" />
    </svg>
    <h3>{{ titulo() }}</h3>
    <p>{{ descricao() }}</p>
    <ng-content />
  `,
})
export class EstadoVazioComponent {
  readonly titulo = input.required<string>();
  readonly descricao = input.required<string>();
}
