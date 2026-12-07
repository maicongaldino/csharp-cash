import { DestroyRef, effect, inject } from '@angular/core';
import type { AbstractControl } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { criarProtecaoSaida } from './protecao-saida.util';

/** Invocar no contexto de injeção da página. Nenhum dado do formulário é persistido aqui. */
export function protegerFormularios(
  controles: readonly AbstractControl[],
  possuiRascunho: () => boolean,
  ocupado: () => boolean,
): void {
  const destroy = inject(DestroyRef);
  const protecao = criarProtecaoSaida();
  const sincronizar = () => protecao.atualizar(possuiRascunho() || ocupado());
  for (const controle of controles) {
    controle.events.pipe(takeUntilDestroyed(destroy)).subscribe(sincronizar);
  }
  effect(sincronizar);
  destroy.onDestroy(protecao.destruir);
}
