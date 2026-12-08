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
    <div #trajeto class="trajeto" popover="manual" inert aria-hidden="true">{{ rotulo() }}</div>
  `,
  styles: `
    :host {
      display: block;
    }
    .aviso {
      display: flow-root;
      inline-size: fit-content;
      max-inline-size: 100%;
      margin-inline-start: auto;
    }
    .trajeto {
      position: fixed;
      inset: 0 auto auto 0;
      margin: 0;
      padding: 0;
      pointer-events: none;
      transform-origin: center;
      border: 1px solid var(--borda-superficie);
      border-radius: var(--raio-controle);
      background: var(--fundo-selecao);
      color: var(--texto);
      font:
        500 0.8125rem/1.2 system-ui,
        sans-serif;
    }
    .trajeto:popover-open {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }
    .trajeto::before {
      content: '';
      inline-size: 8px;
      block-size: 8px;
      border-radius: 50%;
      background: var(--foco);
    }
  `,
  host: { '(document:visibilitychange)': 'sincronizar()' },
})
export class AvisoRecolhivelComponent {
  readonly destino = input<HTMLElement>();
  readonly rotulo = input.required<string>();
  readonly recolhido = output<void>();
  protected mouseSobre = false;
  private readonly aviso = viewChild<ElementRef<HTMLElement>>('aviso');
  private readonly trajeto = viewChild.required<ElementRef<HTMLElement>>('trajeto');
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
        void this.recolher(aviso);
      }, this.restante);
    }
  }

  private async recolher(aviso: HTMLElement): Promise<void> {
    this.recolhendo = true;
    const trajeto = this.trajeto().nativeElement;
    const origem = aviso.firstElementChild?.getBoundingClientRect();
    const destino = this.destino()?.getBoundingClientRect();
    if (
      !origem?.width ||
      origem.bottom <= 0 ||
      origem.top >= window.innerHeight ||
      !destino?.width ||
      document.querySelector('dialog:modal') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof trajeto.showPopover !== 'function'
    ) {
      this.recolhido.emit();
      return;
    }

    trajeto.style.width = `${origem.width}px`;
    trajeto.style.height = `${origem.height}px`;
    aviso.inert = true;
    aviso.style.visibility = 'hidden';
    const x = destino.left + (destino.width - origem.width) / 2;
    const y = destino.top + (destino.height - origem.height) / 2;
    try {
      trajeto.showPopover();
      this.animacao = trajeto.animate(
        [
          { transform: `translate(${origem.left}px, ${origem.top}px)`, opacity: 1 },
          { transform: `translate(${x}px, ${y}px) scale(.16)`, opacity: 0 },
        ],
        { duration: 420, easing: 'cubic-bezier(.35, 0, .2, 1)', fill: 'both' },
      );
      await this.animacao.finished;
    } catch {
      // Uma animação cancelada ainda pode concluir o recolhimento sem movimento.
    } finally {
      if (!this.ciclo.destroyed) {
        if (trajeto.matches(':popover-open')) trajeto.hidePopover();
        this.recolhido.emit();
      }
    }
  }
}
