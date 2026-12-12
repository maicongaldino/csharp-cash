import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** Seleção local de arquivo; validação de conteúdo pertence à funcionalidade consumidora. */
@Component({
  selector: 'app-seletor-arquivo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './seletor-arquivo.component.css',
  host: { class: 'cash-seletor-arquivo' },
  template: `
    <span
      class="cash-arquivo-rotulo"
      [id]="idCampo() + '-rotulo'"
      >{{ rotulo() }}</span
    >
    <div
      class="cash-arquivo-controle"
      [attr.data-desabilitado]="desabilitado()"
    >
      <input
        #campo
        type="file"
        class="sr-only"
        [id]="idCampo()"
        [accept]="aceita()"
        [disabled]="desabilitado()"
        [attr.aria-labelledby]="idCampo() + '-rotulo ' + idCampo() + '-acao'"
        [attr.aria-describedby]="idCampo() + '-nome'"
        (change)="selecionar(campo)"
      />
      <label
        class="cash-arquivo-acao"
        [attr.for]="idCampo()"
        [id]="idCampo() + '-acao'"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4" />
        </svg>
        Escolher arquivo
      </label>
      <span
        class="cash-arquivo-nome"
        [id]="idCampo() + '-nome'"
        aria-live="polite"
      >
        {{ arquivo()?.name ?? 'Nenhum arquivo selecionado' }}
      </span>
      @if (arquivo()) {
        <button
          type="button"
          class="cash-dialogo-fechar"
          aria-label="Remover arquivo selecionado"
          [disabled]="desabilitado()"
          (click)="limpar(campo)"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      }
    </div>
  `,
})
export class SeletorArquivoComponent {
  readonly idCampo = input.required<string>();
  readonly rotulo = input.required<string>();
  readonly aceita = input('');
  readonly arquivo = input<File | null>(null);
  readonly desabilitado = input(false);
  readonly alterado = output<File | null>();

  selecionar(campo: HTMLInputElement): void {
    const arquivo = campo.files?.[0];
    if (!this.desabilitado() && arquivo) this.alterado.emit(arquivo);
    campo.value = '';
  }

  limpar(campo: HTMLInputElement): void {
    if (this.desabilitado()) return;
    campo.value = '';
    this.alterado.emit(null);
    campo.focus();
  }
}
