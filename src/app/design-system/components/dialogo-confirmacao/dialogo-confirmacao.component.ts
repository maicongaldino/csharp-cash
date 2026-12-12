import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { BotaoComponent } from '../botao/botao.component';
import { DialogoAdaptativoComponent } from '../dialogo-adaptativo/dialogo-adaptativo.component';

interface Confirmacao {
  titulo: string;
  descricao: string;
  acao: string;
  executar: () => void | Promise<void>;
  destrutiva?: boolean;
  cancelar?: string;
  aoCancelar?: () => void;
}

@Component({
  selector: 'app-dialogo-confirmacao',
  imports: [BotaoComponent, DialogoAdaptativoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (confirmacao(); as pedido) {
      <app-dialogo-adaptativo
        variante="confirmacao"
        [titulo]="pedido.titulo"
        [ocupado]="processando()"
        (fechar)="cancelar()"
      >
        <p id="descricao-confirmacao">{{ pedido.descricao }}</p>
        <div class="cash-confirmacao-acoes">
          <button
            type="button"
            class="cash-botao-secundario min-h-11 rounded-lg px-4 py-2 text-sm font-semibold"
            data-foco-inicial
            [disabled]="processando()"
            (click)="cancelar()"
          >
            {{ pedido.cancelar ?? 'Cancelar' }}
          </button>
          <app-botao
            [tipo]="pedido.destrutiva ? 'perigo' : 'primario'"
            [carregando]="processando()"
            [cheio]="true"
            (aoClicar)="confirmar()"
          >
            {{ pedido.acao }}
          </app-botao>
        </div>
      </app-dialogo-adaptativo>
    }
  `,
  styles: `
    p {
      margin: 0;
      color: var(--texto-secundario);
    }

    .cash-confirmacao-acoes {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.75rem;
      margin-block-start: 1.25rem;
    }

    @media (max-width: 379px) {
      .cash-confirmacao-acoes > * {
        flex: 1 0 100%;
      }
    }
  `,
})
export class DialogoConfirmacaoComponent {
  protected readonly confirmacao = signal<Confirmacao | null>(null);
  protected readonly processando = signal(false);

  abrir(pedido: Confirmacao): void {
    if (!this.confirmacao()) this.confirmacao.set(pedido);
  }

  descartar(
    executar: () => void,
    descricao = 'As alterações deste formulário serão perdidas.',
  ): void {
    this.abrir({
      titulo: 'Descartar alterações?',
      descricao,
      acao: 'Descartar alterações',
      cancelar: 'Manter rascunho',
      destrutiva: true,
      executar,
    });
  }

  pedirDescarte(descricao: string): Promise<boolean> {
    if (this.confirmacao()) return Promise.resolve(false);
    return new Promise((resolver) => {
      this.abrir({
        titulo: 'Descartar alterações?',
        descricao,
        acao: 'Descartar alterações',
        cancelar: 'Manter rascunho',
        destrutiva: true,
        executar: () => resolver(true),
        aoCancelar: () => resolver(false),
      });
    });
  }

  protected cancelar(): void {
    if (this.processando()) return;
    const pedido = this.confirmacao();
    this.confirmacao.set(null);
    pedido?.aoCancelar?.();
  }

  protected async confirmar(): Promise<void> {
    const pedido = this.confirmacao();
    if (!pedido || this.processando()) return;

    this.processando.set(true);
    try {
      await pedido.executar();
    } finally {
      this.processando.set(false);
      this.confirmacao.set(null);
    }
  }
}
