import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-botao-filtros',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './botao-filtros.component.css',
  host: { class: 'cash-botao-filtros' },
  template: `
    <button
      type="button"
      class="cash-acao-secundaria"
      [attr.aria-label]="
        rotulo() === 'Filtros'
          ? null
          : rotulo() + (quantidade() > 0 ? ' ' + quantidade() : '') + ', filtros financeiros'
      "
      (click)="abrir.emit()"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M4 7h16M7 12h10m-7 5h4" />
      </svg>
      {{ rotulo() }}
      @if (quantidade() > 0) {
        <span class="cash-filtros-contagem">{{ quantidade() }}</span>
      }
    </button>
  `,
})
export class BotaoFiltrosComponent {
  readonly quantidade = input(0);
  readonly rotulo = input('Filtros');
  readonly abrir = output<void>();
}
