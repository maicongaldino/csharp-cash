import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import {
  movimentoReduzido,
  normalizarPreferenciaMovimento,
  type PreferenciaMovimento,
} from './preferencia-movimento';

/** Preferência visual local, independente dos dados financeiros. */
@Injectable({ providedIn: 'root' })
export class MovimentoService {
  private readonly documento = inject(DOCUMENT);
  private readonly ciclo = inject(DestroyRef);
  private readonly chave = 'cash.ui.movimento';
  private readonly consulta = this.documento.defaultView?.matchMedia(
    '(prefers-reduced-motion: reduce)',
  );
  private readonly atual = signal<PreferenciaMovimento>('sistema');
  private readonly sistemaReduzido = signal(this.consulta?.matches ?? false);
  readonly preferencia = this.atual.asReadonly();
  readonly reduzido = computed(() => movimentoReduzido(this.atual(), this.sistemaReduzido()));

  constructor() {
    try {
      this.atual.set(normalizarPreferenciaMovimento(localStorage.getItem(this.chave)));
    } catch {
      // Sem armazenamento, seguir o sistema nesta sessão.
    }
    this.aplicar();
    const aoAlterarSistema = (evento: MediaQueryListEvent) => {
      this.sistemaReduzido.set(evento.matches);
      this.aplicar();
    };
    this.consulta?.addEventListener('change', aoAlterarSistema);
    this.ciclo.onDestroy(() => this.consulta?.removeEventListener('change', aoAlterarSistema));
  }

  alterar(preferencia: PreferenciaMovimento): void {
    this.atual.set(preferencia);
    this.aplicar();
    try {
      localStorage.setItem(this.chave, preferencia);
    } catch {
      // A escolha permanece válida nesta sessão.
    }
  }

  private aplicar(): void {
    this.documento.documentElement.dataset['movimento'] = this.reduzido() ? 'reduzido' : 'completo';
  }
}
