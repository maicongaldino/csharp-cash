import { ChangeDetectionStrategy, Component, output } from '@angular/core';

@Component({
  selector: 'app-filtro-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './filtro-chip.component.css',
  host: { class: 'cash-filtro-chip-host' },
  template: `
    <button
      type="button"
      class="cash-filtro-chip"
      (click)="remover.emit()"
    >
      <span><ng-content /></span>
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="m6 6 12 12M18 6 6 18" />
      </svg>
      <span class="sr-only"> — Remover</span>
    </button>
  `,
})
export class FiltroChipComponent {
  readonly remover = output<void>();
}
