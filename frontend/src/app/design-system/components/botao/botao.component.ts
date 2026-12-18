import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

import { ConfigBotao, TipoBotao } from '../../models/config-botao.model';

@Component({
  selector: 'app-botao',
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      [attr.type]="tipoHtml"
      class="cash-botao"
      [class]="classes()"
      [disabled]="desabilitado || carregando"
      [attr.aria-busy]="carregando"
      (click)="aoClicar.emit()"
    >
      @if (carregando) {
        <span
          class="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden="true"
        ></span>
      }
      <ng-content />
    </button>
  `,
})
export class BotaoComponent implements ConfigBotao {
  @Input() tipo: TipoBotao = 'primario';
  @Input() desabilitado = false;
  @Input() carregando = false;
  @Input() classeExtra = '';
  @Input() cheio = false;
  @Input() tipoHtml: 'button' | 'submit' = 'button';
  @Output() aoClicar = new EventEmitter<void>();

  classes(): string {
    const tiposMap: Record<string, string> = {
      primario: 'cash-botao-primario',
      secundario: 'cash-botao-secundario',
      perigo: 'bg-red-700 hover:bg-red-800 text-white',
      texto: 'cash-botao-texto',
    };
    const tTipo = String(this.tipo);
    const estilos = tiposMap[tTipo] || tiposMap['primario'];
    const largura = this.cheio ? ' w-full' : '';
    return estilos + largura + (this.classeExtra ? ' ' + this.classeExtra : '');
  }
}
