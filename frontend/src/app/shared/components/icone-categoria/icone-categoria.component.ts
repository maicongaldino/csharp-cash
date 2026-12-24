import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

type TomCategoria =
  | 'alimentacao'
  | 'transporte'
  | 'lazer'
  | 'saude'
  | 'casa'
  | 'educacao'
  | 'streaming'
  | 'receita'
  | 'outros';

const MAPA_TOM: Record<string, TomCategoria> = {
  Alimentacao: 'alimentacao',
  Transporte: 'transporte',
  Lazer: 'lazer',
  Saude: 'saude',
  Casa: 'casa',
  Educacao: 'educacao',
  Streaming: 'streaming',
  Outros: 'outros',
  Geral: 'outros',
};

@Component({
  selector: 'app-icone-categoria',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './icone-categoria.component.css',
  template: `
    <span
      class="cash-icone-cat"
      [attr.data-tom]="tom()"
      [attr.data-tamanho]="tamanho()"
      aria-hidden="true"
    >
      <svg
        [attr.width]="tamanho() === 'sm' ? 16 : 20"
        [attr.height]="tamanho() === 'sm' ? 16 : 20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        focusable="false"
      >
        @switch (tom()) {
          @case ('alimentacao') {
            <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
            <path d="M7 2v20" />
            <path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
          }
          @case ('transporte') {
            <path
              d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"
            />
            <circle
              cx="7"
              cy="17"
              r="2"
            />
            <path d="M9 17h6" />
            <circle
              cx="17"
              cy="17"
              r="2"
            />
          }
          @case ('lazer') {
            <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 16.8l-6.2 4.5 2.4-7.4L2 9.4h7.6L12 2z" />
          }
          @case ('saude') {
            <path
              d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"
            />
          }
          @case ('casa') {
            <path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
            <path d="M9 22V12h6v10" />
          }
          @case ('educacao') {
            <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
            <path d="M6 12v5c3 3 9 3 12 0v-5" />
          }
          @case ('streaming') {
            <rect
              x="2"
              y="4"
              width="20"
              height="14"
              rx="2"
            />
            <path d="m10 9 5 2.5-5 2.5V9Z" />
            <path d="M8 21h8" />
          }
          @case ('receita') {
            <path d="M12 19V5" />
            <path d="m5 12 7-7 7 7" />
          }
          @default {
            <path
              d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"
            />
            <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
          }
        }
      </svg>
    </span>
  `,
})
export class IconeCategoriaComponent {
  readonly categoria = input<string>('Outros');
  readonly tipo = input<'despesa' | 'receita'>('despesa');
  readonly tamanho = input<'sm' | 'md'>('md');

  readonly tom = computed<TomCategoria>(() => {
    if (this.tipo() === 'receita') return 'receita';
    return MAPA_TOM[this.categoria()] ?? 'outros';
  });
}
