import {
  Component,
  ElementRef,
  input,
  output,
  viewChild,
  AfterViewInit,
  OnDestroy,
  ChangeDetectionStrategy,
} from '@angular/core';

@Component({
  selector: 'app-dialogo-adaptativo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialogo
      class="cash-dialogo"
      [class.cash-dialogo-lateral]="variante() === 'filtros'"
      [class.cash-dialogo-confirmacao]="variante() === 'confirmacao'"
      [attr.aria-describedby]="variante() === 'confirmacao' ? 'descricao-confirmacao' : null"
      [attr.aria-label]="titulo()"
      aria-modal="true"
      (cancel)="aoCancelar($event)"
    >
      <div class="cash-dialogo-estrutura">
        <header class="cash-dialogo-cabecalho">
          <h2>{{ titulo() }}</h2>
          <button
            type="button"
            class="cash-dialogo-fechar"
            aria-label="Fechar"
            [disabled]="ocupado()"
            (click)="solicitarFechamento()"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <div class="cash-dialogo-corpo"><ng-content /></div>
      </div>
    </dialog>
  `,
})
export class DialogoAdaptativoComponent implements AfterViewInit, OnDestroy {
  readonly titulo = input.required<string>();
  readonly variante = input<'cadastro' | 'filtros' | 'confirmacao'>('cadastro');
  readonly ocupado = input(false);
  readonly fechar = output<void>();
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private elemento: HTMLDialogElement | null = null;
  private acionador: HTMLElement | null = null;

  ngAfterViewInit(): void {
    this.acionador = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const elemento = this.dialogo().nativeElement;
    this.elemento = elemento;
    elemento.showModal();
    elemento.querySelector<HTMLElement>('[data-foco-inicial]')?.focus();
  }

  aoCancelar(evento: Event): void {
    evento.preventDefault();
    evento.stopPropagation();
    this.solicitarFechamento();
  }

  solicitarFechamento(): void {
    if (!this.ocupado()) this.fechar.emit();
  }

  ngOnDestroy(): void {
    if (this.elemento?.open) this.elemento.close();
    if (this.acionador?.isConnected) {
      this.acionador.focus();
    } else {
      document
        .querySelector<HTMLElement>(
          '.cash-cabecalho-pagina button:not([disabled]), .cash-cabecalho-listagem button:not([disabled])',
        )
        ?.focus();
    }
  }
}
