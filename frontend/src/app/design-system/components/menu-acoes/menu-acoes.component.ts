import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

export interface AcaoContextual {
  id: string;
  rotulo: string;
  perigo?: boolean;
}

/** Ações contextuais em top layer, sem deslocar o conteúdo da página. */
@Component({
  selector: 'app-menu-acoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './menu-acoes.component.css',
  template: `
    <button
      #gatilho
      type="button"
      class="cash-acao-secundaria cash-menu-gatilho"
      [attr.aria-label]="rotulo()"
      [attr.aria-expanded]="aberto()"
      [attr.aria-controls]="id()"
      aria-haspopup="dialog"
      [attr.popovertarget]="id()"
      [disabled]="desabilitado()"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <circle
          cx="5"
          cy="12"
          r="1.6"
        />
        <circle
          cx="12"
          cy="12"
          r="1.6"
        />
        <circle
          cx="19"
          cy="12"
          r="1.6"
        />
      </svg>
    </button>
    <div
      #painel
      popover="auto"
      class="cash-menu-acoes"
      [id]="id()"
      role="dialog"
      [attr.aria-label]="rotulo()"
      (beforetoggle)="preparar($event)"
      (toggle)="sincronizar()"
    >
      @for (acao of acoes(); track acao.id) {
        <button
          type="button"
          [attr.data-acao]="acao.id"
          [class.cash-menu-perigo]="acao.perigo"
          [disabled]="desabilitado()"
          (click)="escolher(acao.id)"
        >
          {{ acao.rotulo }}
        </button>
      }
    </div>
  `,
})
export class MenuAcoesComponent {
  readonly id = input.required<string>();
  readonly rotulo = input.required<string>();
  readonly acoes = input.required<readonly AcaoContextual[]>();
  readonly desabilitado = input(false);
  readonly selecionado = output<string>();
  protected readonly aberto = signal(false);
  private readonly gatilho = viewChild.required<ElementRef<HTMLButtonElement>>('gatilho');
  private readonly painel = viewChild.required<ElementRef<HTMLElement>>('painel');

  preparar(evento: Event): void {
    if (!(evento instanceof ToggleEvent) || evento.newState !== 'open') return;
    const painel = this.painel().nativeElement;
    const caixa = this.gatilho().nativeElement.getBoundingClientRect();
    const largura = Math.min(256, window.innerWidth - 24);
    const altura = this.acoes().length * 52 + 12;
    const abaixo = window.innerHeight - caixa.bottom - 12;
    const acima = caixa.top - 12;
    const abrirAbaixo = abaixo >= altura || abaixo >= acima;
    painel.style.setProperty('--menu-largura', largura + 'px');
    painel.style.setProperty(
      '--menu-esquerda',
      Math.max(12, Math.min(caixa.right - largura, window.innerWidth - largura - 12)) + 'px',
    );
    painel.style.setProperty('--menu-topo', abrirAbaixo ? caixa.bottom + 6 + 'px' : 'auto');
    painel.style.setProperty(
      '--menu-base',
      abrirAbaixo ? 'auto' : window.innerHeight - caixa.top + 6 + 'px',
    );
    painel.style.setProperty('--menu-altura', Math.max(44, abrirAbaixo ? abaixo : acima) + 'px');
  }

  sincronizar(): void {
    const painel = this.painel().nativeElement;
    const aberto = painel.matches(':popover-open');
    this.aberto.set(aberto);
    if (aberto) painel.querySelector<HTMLButtonElement>('button:enabled')?.focus();
  }

  escolher(id: string): void {
    if (this.desabilitado() || !this.acoes().some((acao) => acao.id === id)) return;
    this.fechar();
    this.gatilho().nativeElement.focus();
    this.selecionado.emit(id);
  }

  @HostListener('window:resize')
  fechar(): void {
    const painel = this.painel().nativeElement;
    if (painel.matches(':popover-open')) painel.hidePopover();
  }
}
