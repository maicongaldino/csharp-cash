import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FundoDialogoDirective } from '../../directives/fundo-dialogo.directive';

export interface OpcaoSeletor {
  valor: string;
  rotulo: string;
  desabilitada?: boolean;
}

/** Seletor em top layer: não fica atrás de um diálogo de cadastro. */
@Component({
  selector: 'app-seletor-opcoes',
  imports: [FundoDialogoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './seletor-opcoes.component.css',
  templateUrl: './seletor-opcoes.component.html',
})
export class SeletorOpcoesComponent {
  readonly id = input.required<string>();
  readonly rotulo = input.required<string>();
  readonly valor = input('');
  readonly opcoes = input.required<readonly OpcaoSeletor[]>();
  readonly desabilitado = input(false);
  readonly invalido = input(false);
  readonly descricao = input<string | null>(null);
  readonly obrigatorio = input(false);
  readonly alterado = output<string>();
  readonly tocado = output<void>();
  readonly aberto = signal(false);
  readonly busca = signal('');
  private readonly gatilho = viewChild.required<ElementRef<HTMLButtonElement>>('gatilho');
  private readonly painel = viewChild.required<ElementRef<HTMLDialogElement>>('painel');

  readonly selecionado = computed(
    () => this.opcoes().find((opcao) => opcao.valor === this.valor())?.rotulo ?? 'Selecione',
  );
  readonly filtradas = computed(() => {
    const normalizar = (texto: string) =>
      texto
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .trim();
    const busca = normalizar(this.busca());
    return this.opcoes().filter((opcao) => normalizar(opcao.rotulo).includes(busca));
  });

  abrir(): void {
    if (this.desabilitado() || this.aberto()) return;
    this.busca.set('');
    const painel = this.painel().nativeElement;
    const caixa = this.gatilho().nativeElement.getBoundingClientRect();
    const largura = Math.min(Math.max(caixa.width, 240), window.innerWidth - 24);
    const abaixo = window.innerHeight - caixa.bottom - 12;
    const acima = caixa.top - 12;
    const abrirAbaixo = abaixo >= 240 || abaixo >= acima;
    painel.style.setProperty('--seletor-largura', largura + 'px');
    painel.style.setProperty(
      '--seletor-esquerda',
      Math.max(12, Math.min(caixa.left, window.innerWidth - largura - 12)) + 'px',
    );
    painel.style.setProperty('--seletor-topo', abrirAbaixo ? caixa.bottom + 6 + 'px' : 'auto');
    painel.style.setProperty(
      '--seletor-base',
      abrirAbaixo ? 'auto' : window.innerHeight - caixa.top + 6 + 'px',
    );
    painel.style.setProperty(
      '--seletor-altura',
      Math.max(120, abrirAbaixo ? abaixo : acima) + 'px',
    );
    this.aberto.set(true);
    painel.showModal();
    const selecionada = painel.querySelector<HTMLButtonElement>(
      'button[data-valor][aria-pressed=true]:enabled',
    );
    (selecionada ?? painel.querySelector<HTMLButtonElement>('button[data-valor]:enabled'))?.focus();
  }

  fechar(): void {
    if (!this.aberto()) return;
    this.painel().nativeElement.close();
    this.aberto.set(false);
    this.busca.set('');
    this.tocado.emit();
    this.gatilho().nativeElement.focus();
  }

  cancelar(evento: Event): void {
    evento.preventDefault();
    evento.stopPropagation();
    this.fechar();
  }

  escolher(valor: string): void {
    if (
      this.desabilitado() ||
      !this.opcoes().some((opcao) => opcao.valor === valor && !opcao.desabilitada)
    )
      return;
    this.alterado.emit(valor);
    this.fechar();
  }

  navegar(evento: KeyboardEvent): void {
    const botoes = Array.from(
      this.painel().nativeElement.querySelectorAll<HTMLButtonElement>('button[data-valor]:enabled'),
    );
    const indice = botoes.indexOf(evento.currentTarget as HTMLButtonElement);
    let proximo: number;
    switch (evento.key) {
      case 'ArrowDown':
        proximo = (indice + 1) % botoes.length;
        break;
      case 'ArrowUp':
        proximo = (indice - 1 + botoes.length) % botoes.length;
        break;
      case 'Home':
        proximo = 0;
        break;
      case 'End':
        proximo = botoes.length - 1;
        break;
      default:
        return;
    }
    evento.preventDefault();
    botoes[proximo]?.focus();
  }
}
