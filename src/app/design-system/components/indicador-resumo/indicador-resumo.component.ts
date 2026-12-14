import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Valor já formatado pela feature, sem regra financeira no Design System. */
@Component({
  selector: 'app-indicador-resumo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './indicador-resumo.component.css',
  host: { class: 'cash-panel cash-indicador-resumo', role: 'article' },
  template: `
    <h2>{{ rotulo() }}</h2>
    <p
      class="cash-indicador-valor tabular-nums"
      [attr.data-tom]="tom()"
    >
      {{ valor() }}
    </p>
    @if (dica()) {
      <p class="cash-indicador-dica">{{ dica() }}</p>
    }
  `,
})
export class IndicadorResumoComponent {
  readonly rotulo = input.required<string>();
  readonly valor = input.required<string | number | null>();
  readonly dica = input('');
  readonly tom = input<'neutro' | 'sucesso' | 'atencao' | 'erro'>('neutro');
}
