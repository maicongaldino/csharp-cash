import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

@Component({
  selector: 'app-abas-simulador',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ` <div
    class="sim-abas"
    role="tablist"
    [attr.aria-label]="descricao()"
  >
    <button
      #primeira
      type="button"
      role="tab"
      (keydown)="navegar($event, primeira, segunda)"
      [id]="'tab-' + principal()"
      [attr.aria-controls]="tabela() ? null : 'painel-' + principal()"
      [attr.aria-selected]="!tabela()"
      [tabIndex]="tabela() ? -1 : 0"
      (click)="tabela.set(false)"
    >
      {{ rotulo() }}
    </button>
    <button
      #segunda
      type="button"
      role="tab"
      (keydown)="navegar($event, primeira, segunda)"
      [id]="'tab-' + alternativa()"
      [attr.aria-controls]="tabela() ? 'painel-' + alternativa() : null"
      [attr.aria-selected]="tabela()"
      [tabIndex]="tabela() ? 0 : -1"
      (click)="tabela.set(true)"
    >
      {{ rotuloTabela() }}
    </button>
  </div>`,
})
export class AbasSimuladorComponent {
  readonly descricao = input.required<string>();
  readonly principal = input.required<string>();
  readonly alternativa = input.required<string>();
  readonly rotulo = input.required<string>();
  readonly rotuloTabela = input('Tabela');
  readonly tabela = model.required<boolean>();

  navegar(evento: KeyboardEvent, primeira: HTMLButtonElement, segunda: HTMLButtonElement): void {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(evento.key)) return;
    evento.preventDefault();
    const usarSegunda = evento.key === 'End' || (evento.key !== 'Home' && !this.tabela());
    const destino = usarSegunda ? segunda : primeira;
    destino.focus();
    destino.click();
  }
}
