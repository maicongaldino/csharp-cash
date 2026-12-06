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
      (pointerdown)="aoPressionar($event)"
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
        @if (variante() === 'filtros') {
          <footer class="cash-dialogo-rodape">
            <ng-content select="app-acoes-filtros" />
          </footer>
        }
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
  private pressionouFora = false;
  private fechando = false;

  ngAfterViewInit(): void {
    this.acionador = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const elemento = this.dialogo().nativeElement;
    this.elemento = elemento;
    // O fundo só recebe clique de ponteiro. Por teclado, o dialog oferece Escape e Fechar.
    elemento.addEventListener('click', this.aoClicarNoFundo);
    elemento.showModal();
    elemento.querySelector<HTMLElement>('[data-foco-inicial]')?.focus();
  }

  aoCancelar(evento: Event): void {
    evento.preventDefault();
    evento.stopPropagation();
    this.solicitarFechamento();
  }

  aoPressionar(evento: PointerEvent): void {
    this.pressionouFora =
      this.variante() === 'filtros' &&
      evento.isPrimary &&
      evento.button === 0 &&
      this.clicouFora(evento);
  }

  private readonly aoClicarNoFundo = (evento: MouseEvent): void => {
    const descartar = this.pressionouFora && evento.detail > 0 && this.clicouFora(evento);
    this.pressionouFora = false;
    if (descartar) this.solicitarFechamento();
  };

  private clicouFora(evento: MouseEvent): boolean {
    if (!this.elemento || evento.target !== this.elemento) return false;
    const { left, right, top, bottom } = this.elemento.getBoundingClientRect();
    return (
      evento.clientX < left ||
      evento.clientX >= right ||
      evento.clientY < top ||
      evento.clientY >= bottom
    );
  }

  solicitarFechamento(): void {
    if (this.ocupado() || this.fechando) return;
    const elemento = this.elemento;
    if (this.variante() !== 'filtros' || !elemento) {
      this.fechar.emit();
      return;
    }
    this.fechando = true;
    elemento.classList.add('cash-dialogo-saindo');
    const concluir = () => {
      if (this.elemento === elemento) this.fechar.emit();
    };
    const animacoes = elemento.getAnimations();
    if (!animacoes.length) {
      concluir();
      return;
    }
    void Promise.allSettled(animacoes.map((animacao) => animacao.finished)).then(concluir);
  }

  ngOnDestroy(): void {
    this.elemento?.removeEventListener('click', this.aoClicarNoFundo);
    if (this.elemento?.open) this.elemento.close();
    this.elemento = null;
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
