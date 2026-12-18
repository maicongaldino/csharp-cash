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
  const sincronizar = () => {
    // Ler os signals de operação mesmo quando o formulário está sujo. Após reset durante
    // a gravação, a mudança para ocioso precisa remover o listener.
    const operacaoPendente = ocupado();
    protecao.atualizar(possuiRascunho() || operacaoPendente);
  };
  for (const controle of controles) {
    controle.events.pipe(takeUntilDestroyed(destroy)).subscribe(sincronizar);
  }
  effect(sincronizar);
  destroy.onDestroy(protecao.destruir);
}
