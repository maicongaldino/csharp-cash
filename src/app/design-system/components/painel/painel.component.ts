import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Painel de conteúdo compartilhado, sem regras de negócio. */
@Component({
  selector: 'app-painel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'cash-panel block space-y-4',
    role: 'group',
    '[attr.aria-label]': 'titulo()',
  },
  template: `
    <h2 class="text-lg font-semibold">{{ titulo() }}</h2>
    <ng-content />
  `,
})
export class PainelComponent {
  readonly titulo = input.required<string>();
}
