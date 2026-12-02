import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

import { ConfigBotao, TipoBotao, TamanhoBotao } from '../../models/config-botao.model';

@Component({
  selector: 'app-botao',
  imports: [],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      [attr.type]="tipoHtml"
      class="inline-flex min-h-11 items-center justify-center font-semibold transition rounded-xl disabled:opacity-60 disabled:cursor-not-allowed"
      [class]="classes()"
      [disabled]="desabilitado || carregando"
      [attr.aria-busy]="carregando"
      (click)="aoClicar.emit()"
    >
      @if (carregando) {
        <span
          class="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white/60 border-t-transparent"
          aria-hidden="true"
        ></span>
      }
      <ng-content />
    </button>
  `,
})
export class BotaoComponent implements ConfigBotao {
  @Input() tipo: TipoBotao = 'primario';
  @Input() tamanho: TamanhoBotao = 'medio';
  @Input() desabilitado = false;
  @Input() carregando = false;
  @Input() classeExtra = '';
  @Input() cheio = false;
  @Input() tipoHtml: 'button' | 'submit' = 'button';
  @Output() aoClicar = new EventEmitter<void>();

  classes(): string {
    const tTam = String(this.tamanho);
    const baseTamanho =
      tTam === 'pequeno'
        ? 'px-3 py-1 text-xs'
        : tTam === 'grande'
          ? 'px-6 py-3 text-base'
          : 'px-4 py-2 text-sm';

    const tiposMap: Record<string, string> = {
      primario:
        'bg-purple-700 hover:bg-purple-800 text-white font-semibold',
      secundario: 'border border-purple-500/40 text-purple-300 hover:bg-purple-500/10',
      perigo: 'bg-red-700 hover:bg-red-800 text-white',
      texto: 'text-purple-300 hover:text-purple-200 bg-transparent',
    };
    const tTipo = String(this.tipo);
    const estilos = tiposMap[tTipo] || tiposMap['primario'];
    const largura = this.cheio ? ' w-full' : '';
    return baseTamanho + ' ' + estilos + largura + (this.classeExtra ? ' ' + this.classeExtra : '');
  }
}
