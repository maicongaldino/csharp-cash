import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-aviso-recolhivel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #aviso
      class="aviso"
      (mouseenter)="mouseSobre = true; sincronizar()"
      (mouseleave)="mouseSobre = false; sincronizar()"
      (focusin)="sincronizar()"
      (focusout)="reavaliarFoco()"
    >
      <ng-content />
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      z-index: 45;
      pointer-events: none;
      inset-inline-end: clamp(12px, 2vw, 28px);
      inset-block-end: calc(52px + env(safe-area-inset-bottom, 0px));
      inline-size: min(22rem, calc(100% - 24px));
    }
    .aviso {
      pointer-events: auto;
      inline-size: 100%;
      transform-origin: center;
    }
    @media (max-width: 767px) {
      :host {
        inset-block-end: calc(84px + env(safe-area-inset-bottom, 0px));
      }
    }
  `,
  host: { '(document:visibilitychange)': 'sincronizar()' },
})
export class AvisoRecolhivelComponent {
  readonly destino = input<HTMLElement>();
  readonly recolhido = output<void>();
  protected mouseSobre = false;
  private readonly aviso = viewChild<ElementRef<HTMLElement>>('aviso');
  private readonly ciclo = inject(DestroyRef);
  private temporizador?: ReturnType<typeof setTimeout>;
  private restante = 5000;
  private inicio = 0;
  private recolhendo = false;
  private animacao?: Animation;

  constructor() {
    afterNextRender(() => this.sincronizar());
    this.ciclo.onDestroy(() => {
      clearTimeout(this.temporizador);
      this.animacao?.cancel();
    });
  }

  protected reavaliarFoco(): void {
    queueMicrotask(() => this.sincronizar());
  }

  protected sincronizar(): void {
    const aviso = this.aviso()?.nativeElement;
    if (this.ciclo.destroyed || this.recolhendo || !aviso) return;
    if (document.hidden || this.mouseSobre || aviso.contains(document.activeElement)) {
      if (this.temporizador !== undefined) {
        clearTimeout(this.temporizador);
        this.temporizador = undefined;
        this.restante = Math.max(0, this.restante - (performance.now() - this.inicio));
      }
    } else if (this.temporizador === undefined) {
      this.inicio = performance.now();
      this.temporizador = setTimeout(() => {
        this.temporizador = undefined;
        this.restante = 0;
        if (document.hidden || this.mouseSobre || aviso.contains(document.activeElement)) return;
        void this.recolher(aviso);
      }, this.restante);
    }
  }

  private async recolher(aviso: HTMLElement): Promise<void> {
    this.recolhendo = true;
    const origem = aviso.getBoundingClientRect();
    const destino = this.destino()?.getBoundingClientRect();
    if (
      !origem.width ||
      origem.bottom <= 0 ||
      origem.top >= window.innerHeight ||
      !destino?.width ||
      document.querySelector('dialog:modal') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof aviso.animate !== 'function'
    ) {
      this.recolhido.emit();
      return;
    }

    const x = destino.left + destino.width / 2 - origem.left - origem.width / 2;
    const y = destino.top + destino.height / 2 - origem.top - origem.height / 2;
    aviso.inert = true;
    try {
      // O mesmo elemento permanece visível até chegar ao sino: sem cópia ou reflow.
      this.animacao = aviso.animate(
        [
          { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1, offset: 0 },
          {
            transform: `translate3d(${x * 0.18}px, ${y * 0.18}px, 0) scale(.94)`,
            opacity: 1,
            offset: 0.22,
          },
          {
            transform: `translate3d(${x * 0.94}px, ${y * 0.94}px, 0) scale(.32)`,
            opacity: 0.96,
            offset: 0.82,
          },
          {
            transform: `translate3d(${x}px, ${y}px, 0) scale(.12)`,
            opacity: 0,
            offset: 1,
          },
        ],
        { duration: 700, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'both' },
      );
      await this.animacao.finished;
    } catch {
      // Cancelamento ou falta de suporte não impede consultar o aviso na central.
    } finally {
      if (!this.ciclo.destroyed) this.recolhido.emit();
    }
  }
}
