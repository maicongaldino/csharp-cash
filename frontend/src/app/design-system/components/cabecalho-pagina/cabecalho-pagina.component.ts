import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Identificação da página; ações específicas pertencem à feature consumidora. */
@Component({
  selector: 'app-cabecalho-pagina',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'cash-cabecalho-pagina',
    '[class.cash-cabecalho-compacto]': 'compacto()',
  },
  template: `
    <div class="cash-cabecalho-texto">
      <h1>{{ titulo() }}</h1>
      @if (descricao()) {
        <p>{{ descricao() }}</p>
      }
    </div>
    <div class="cash-cabecalho-acoes"><ng-content /></div>
  `,
})
export class CabecalhoPaginaComponent {
  readonly titulo = input.required<string>();
  readonly descricao = input<string>();
  readonly compacto = input(false);
}
