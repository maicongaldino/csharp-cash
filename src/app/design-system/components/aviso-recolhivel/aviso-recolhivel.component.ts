import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MovimentoService } from '../../../core/services/movimento.service';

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
        inset-inline: 0;
        margin-inline: auto;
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
  private readonly movimento = inject(MovimentoService);
  private temporizador?: ReturnType<typeof setTimeout>;
  private restante = 5000;
  private inicio = 0;
  private recolhendo = false;
  private animacao?: Animation;

  constructor() {
    afterNextRender(() => this.sincronizar());
    effect(() => {
      if (this.movimento.reduzido()) this.animacao?.cancel();
    });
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
    const elementoDestino = this.destino();
    const destino = elementoDestino?.getBoundingClientRect();
    // Diagnóstico de UI: apenas o resultado da transição, sem dados financeiros.
    const diagnostico = document.documentElement.dataset;
    let motivoSemTrajeto: string | undefined;
    if (!origem.width || origem.bottom <= 0 || origem.top >= window.innerHeight) {
      motivoSemTrajeto = 'origem-fora-da-tela';
    } else if (!elementoDestino?.isConnected || !destino?.width || !destino.height) {
      motivoSemTrajeto = 'destino-indisponivel';
    } else if (document.querySelector('dialog:modal')) {
      motivoSemTrajeto = 'dialogo-aberto';
    } else if (this.movimento.reduzido()) {
      motivoSemTrajeto = 'movimento-reduzido';
    } else if (typeof aviso.animate !== 'function') {
      motivoSemTrajeto = 'sem-api-de-animacao';
    }
    if (motivoSemTrajeto || !elementoDestino || !destino) {
      diagnostico['avisoRecolhimento'] = motivoSemTrajeto ?? 'destino-indisponivel';
      this.recolhido.emit();
      return;
    }

    const x = destino.left + destino.width / 2 - origem.left - origem.width / 2;
    const y = destino.top + destino.height / 2 - origem.top - origem.height / 2;
    aviso.inert = true;
    diagnostico['avisoRecolhimento'] = 'em-trajeto';
    try {
      // A trajetória começa com uma elevação, ganha velocidade e desacelera no sino.
      const curva = Math.min(32, origem.width * 0.09);
      this.animacao = aviso.animate(
        [
          {
            transform: 'translate3d(0, 0, 0) scale(1)',
            opacity: 1,
            offset: 0,
            easing: 'cubic-bezier(.42, 0, .8, .65)',
          },
          {
            transform: `translate3d(${x * 0.1 - curva * 0.25}px, ${y * 0.13}px, 0) scale(.98)`,
            opacity: 1,
            offset: 0.18,
          },
          {
            transform: `translate3d(${x * 0.45 - curva}px, ${y * 0.5}px, 0) scale(.78)`,
            opacity: 1,
            offset: 0.5,
          },
          {
            transform: `translate3d(${x * 0.8 - curva * 0.4}px, ${y * 0.82}px, 0) scale(.45)`,
            opacity: 1,
            offset: 0.78,
            easing: 'cubic-bezier(.15, .65, .35, 1)',
          },
          {
            transform: `translate3d(${x}px, ${y}px, 0) scale(.07, .24)`,
            opacity: 0.88,
            offset: 1,
          },
        ],
        { duration: 1000, easing: 'linear', fill: 'both' },
      );
      await this.animacao.finished;
      diagnostico['avisoRecolhimento'] = 'trajeto-concluido';
      if (!this.ciclo.destroyed && elementoDestino.isConnected && !this.movimento.reduzido()) {
        // Feedback único de recebimento, simultâneo à atualização do contador.
        elementoDestino.animate(
          [
            { transform: 'scale(1)' },
            { transform: 'scale(1.16)', backgroundColor: 'var(--fundo-selecao)', offset: 0.35 },
            { transform: 'scale(1)' },
          ],
          { duration: 360, easing: 'cubic-bezier(.2, .65, .3, 1)' },
        );
      }
    } catch {
      if (diagnostico['avisoRecolhimento'] === 'em-trajeto') {
        diagnostico['avisoRecolhimento'] = this.movimento.reduzido()
          ? 'movimento-reduzido'
          : 'trajeto-interrompido';
      }
      // Cancelamento ou falta de suporte não impede consultar o aviso na central.
    } finally {
      if (!this.ciclo.destroyed) this.recolhido.emit();
    }
  }
}
