import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

@Directive({
  selector: '[appEdicaoSimulador]',
  host: {
    '(focusin)': 'prepararCampo($event)',
    '(keydown)': 'avancar($event)',
  },
})
export class EdicaoSimuladorDirective {
  private readonly pagina = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destruir = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const campos = this.pagina.querySelectorAll<HTMLInputElement>(
        '.sim-controles input:not([type=range])',
      );
      campos.forEach((campo, indice) => {
        campo.enterKeyHint = indice === campos.length - 1 ? 'done' : 'next';
      });
      const janela = window.visualViewport;
      if (!janela) return;
      const atualizar = () => {
        const deslocamento =
          janela.scale === 1 && this.mobile()
            ? Math.max(0, window.innerHeight - janela.height - janela.offsetTop)
            : 0;
        this.pagina.style.setProperty('--sim-teclado', deslocamento + 'px');
      };
      const ajustar = () => {
        atualizar();
        this.revelarCampo();
      };
      janela.addEventListener('resize', ajustar);
      janela.addEventListener('scroll', atualizar);
      this.destruir.onDestroy(() => {
        janela.removeEventListener('resize', ajustar);
        janela.removeEventListener('scroll', atualizar);
      });
    });
  }

  prepararCampo(evento: FocusEvent): void {
    const campo = evento.target;
    if (!this.mobile() || !(campo instanceof HTMLInputElement) || campo.type === 'range') return;
    campo.enterKeyHint = this.proximo(campo) ? 'next' : 'done';
    requestAnimationFrame(() => {
      if (document.activeElement !== campo) return;
      if (campo.inputMode === 'numeric' && campo.type === 'text') campo.select();
      this.revelarCampo();
    });
  }

  avancar(evento: KeyboardEvent): void {
    const campo = evento.target;
    if (
      evento.key !== 'Enter' ||
      evento.isComposing ||
      !this.mobile() ||
      !(campo instanceof HTMLInputElement) ||
      campo.type === 'range'
    )
      return;
    evento.preventDefault();
    const seguinte = this.proximo(campo);
    if (seguinte) seguinte.focus();
    else campo.blur();
  }

  private proximo(campo: HTMLInputElement): HTMLInputElement | undefined {
    const campos = Array.from(
      this.pagina.querySelectorAll<HTMLInputElement>(
        '.sim-controles input:not([type=range]):enabled:not([readonly])',
      ),
    );
    return campos[campos.indexOf(campo) + 1];
  }

  private mobile(): boolean {
    return window.matchMedia('(max-width: 767px)').matches;
  }

  private revelarCampo(): void {
    const campo = document.activeElement;
    const janela = window.visualViewport;
    if (
      !this.mobile() ||
      !janela ||
      janela.scale !== 1 ||
      !(campo instanceof HTMLInputElement) ||
      !this.pagina.contains(campo)
    )
      return;
    const area = campo.getBoundingClientRect();
    const resumo = this.pagina.querySelector<HTMLElement>(
      'app-resumo-simulador:not(.sim-resumo-oculto) .sim-resumo-mobile',
    );
    const limite = janela.offsetTop + janela.height - (resumo?.offsetHeight ?? 0) - 16;
    if (area.bottom > limite || area.top < janela.offsetTop + 64) {
      window.scrollBy({
        top: area.top + area.height / 2 - (limite + janela.offsetTop + 64) / 2,
        behavior: 'instant',
      });
    }
  }
}
