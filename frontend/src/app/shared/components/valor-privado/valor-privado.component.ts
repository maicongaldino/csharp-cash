import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { PrivacidadeService } from '../../privacidade/privacidade.service';

@Component({
  selector: 'app-valor-privado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (trecho of trechos(); track $index) {
      @if (!$first) {
        <span
          aria-hidden="true"
          class="whitespace-nowrap"
          >{{ privacidade.mascara }}</span><span class="sr-only">{{ privacidade.descricao }}</span>
      }
      {{ trecho }}
    }
  `,
})
export class ValorPrivadoComponent {
  readonly texto = input.required<string | null>();
  protected readonly privacidade = inject(PrivacidadeService);
  protected readonly trechos = computed(() => {
    const texto = this.texto() ?? '';
    return this.privacidade.valoresOcultos() ? texto.split(/R\$\s*[\d.]+,\d{2}/g) : [texto];
  });
}
