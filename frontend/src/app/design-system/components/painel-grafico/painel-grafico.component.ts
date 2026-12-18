import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-painel-grafico',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'cash-panel cash-painel-grafico block min-w-0',
    role: 'group',
    '[attr.aria-label]': 'titulo()',
  },
  template: `
    <header>
      <h3 class="text-lg font-semibold">{{ titulo() }}</h3>
      @if (descricao()) {
        <p class="mt-1 text-sm text-(--texto-secundario)">{{ descricao() }}</p>
      }
    </header>
    <ng-content />
  `,
})
export class PainelGraficoComponent {
  readonly titulo = input.required<string>();
  readonly descricao = input('');
}
