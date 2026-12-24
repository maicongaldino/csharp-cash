import {
  ChangeDetectionStrategy,
  Component,
  input,
  afterNextRender,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';

@Component({
  selector: 'app-resumo-simulador',
  host: { '[class.sim-resumo-oculto]': 'oculto()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="sim-resumo-mobile"
      (click)="abrirResultado()"
    >
      <span class="sim-resumo-mobile-texto"><ng-content /></span>
      <span class="sim-resumo-mobile-acao">Ver detalhes</span>
    </button>
  `,
})
export class ResumoSimuladorComponent {
  readonly destino = input.required<HTMLElement>();

  readonly alturaResumo = input(180);
  readonly oculto = signal(false);
  private readonly destruir = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      // Aguarda espaço para ler o resultado antes de recolher a barra.
      const observador = new IntersectionObserver(
        ([entrada]) => {
          this.oculto.set(entrada.isIntersecting || entrada.boundingClientRect.top < 0);
        },
        { rootMargin: '0px 0px -' + this.alturaResumo() + 'px 0px' },
      );
      observador.observe(this.destino());
      this.destruir.onDestroy(() => observador.disconnect());
    });
  }

  abrirResultado(): void {
    const painel = this.destino();
    painel.focus({ preventScroll: true });
    painel.scrollIntoView();
  }
}
