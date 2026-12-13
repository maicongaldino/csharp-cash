import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { direcaoDeslize, paginaAdjacente, type GrupoAnalises } from './navegacao-analises.util';

@Component({
  selector: 'app-central-analises',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './central-analises.component.html',
  styleUrl: './central-analises.component.css',
})
export class CentralAnalisesComponent {
  readonly grupos = input.required<readonly GrupoAnalises[]>();
  readonly pagina = input.required<string>();
  readonly paginaAlterada = output<string>();
  readonly grupoAtivo = computed(() =>
    this.grupos().find((grupo) => grupo.paginas.some((pagina) => pagina.id === this.pagina())),
  );
  readonly paginas = computed(() => this.grupoAtivo()?.paginas ?? []);
  readonly indice = computed(() => this.paginas().findIndex((pagina) => pagina.id === this.pagina()));
  readonly atual = computed(() => this.paginas()[this.indice()]);
  private readonly conteudo = viewChild<ElementRef<HTMLElement>>('conteudo');
  private readonly seletorPagina = viewChild<ElementRef<HTMLElement>>('seletorPagina');
  private inicio: { id: number; x: number; y: number } | null = null;

  selecionar(id: string): void {
    if (id === this.pagina() || !this.grupos().some((g) => g.paginas.some((p) => p.id === id))) {
      return;
    }
    if (this.conteudo()?.nativeElement.contains(document.activeElement)) {
      this.seletorPagina()?.nativeElement.focus();
    }
    this.paginaAlterada.emit(id);
  }

  navegar(direcao: -1 | 1): void {
    this.selecionar(paginaAdjacente(this.paginas(), this.pagina(), direcao));
  }

  iniciarGesto(evento: PointerEvent): void {
    this.inicio = null;
    if (
      evento.pointerType !== 'touch' ||
      !evento.isPrimary ||
      !(evento.target instanceof Element) ||
      evento.target.closest('button, a, input, select, textarea, dialog, [role=button]')
    ) {
      return;
    }
    this.inicio = { id: evento.pointerId, x: evento.clientX, y: evento.clientY };
  }

  concluirGesto(evento: PointerEvent): void {
    const inicio = this.inicio;
    this.inicio = null;
    if (!inicio || inicio.id !== evento.pointerId) return;
    const direcao = direcaoDeslize(evento.clientX - inicio.x, evento.clientY - inicio.y);
    if (direcao) this.navegar(direcao);
  }

  cancelarGesto(): void {
    this.inicio = null;
  }
}
