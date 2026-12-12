import { signal } from '@angular/core';

/** Separa edição temporária do filtro aplicado; períodos e regras ficam na feature. */
export function criarRascunhoFiltros<T extends Record<string, string>>(inicial: T) {
  const vazio = { ...inicial };
  const estado = signal<T>({ ...vazio });
  return {
    valor: estado.asReadonly(),
    carregar(atual: T): void {
      estado.set({ ...atual });
    },
    alterar<K extends keyof T>(chave: K, valor: T[K]): void {
      estado.update((atual) => ({ ...atual, [chave]: valor }));
    },
    limpar(): void {
      estado.set({ ...vazio });
    },
  };
}
