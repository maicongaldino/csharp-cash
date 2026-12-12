import { Directive, ElementRef, inject, output } from '@angular/core';

/** Solicita fechamento apenas quando o gesto começa e termina no fundo do diálogo. */
@Directive({
  selector: 'dialog[appFundoDialogo]',
  host: {
    '(pointerdown)': 'aoPressionar($event)',
    '(pointerup)': 'aoSoltar($event)',
    '(pointercancel)': 'cancelarGesto()',
    '(close)': 'cancelarGesto()',
    '(click)': 'aoClicar($event)',
  },
})
export class FundoDialogoDirective {
  readonly cliqueFora = output<void>();
  private readonly dialogo = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement;
  private pressionouFora = false;

  aoPressionar(evento: PointerEvent): void {
    this.pressionouFora = evento.isPrimary && evento.button === 0 && this.fora(evento);
  }

  aoSoltar(evento: PointerEvent): void {
    this.pressionouFora = this.pressionouFora && evento.isPrimary && this.fora(evento);
  }

  cancelarGesto(): void {
    this.pressionouFora = false;
  }

  aoClicar(evento: MouseEvent): void {
    const fechar = this.pressionouFora && evento.detail > 0 && this.fora(evento);
    this.cancelarGesto();
    if (fechar) this.cliqueFora.emit();
  }

  private fora(evento: MouseEvent): boolean {
    if (!this.dialogo.open || evento.target !== this.dialogo) return false;
    const { left, right, top, bottom } = this.dialogo.getBoundingClientRect();
    return (
      evento.clientX < left ||
      evento.clientX >= right ||
      evento.clientY < top ||
      evento.clientY >= bottom
    );
  }
}
