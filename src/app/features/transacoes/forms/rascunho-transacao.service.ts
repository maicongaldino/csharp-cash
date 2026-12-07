import { Injectable, inject, signal } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { criarFormularioTransacao } from './transacoes.form';

/** Mantém o formulário em memória entre navegações da mesma base. */
@Injectable({ providedIn: 'root' })
export class RascunhoTransacaoService {
  private readonly fb = inject(FormBuilder);
  private atual?: ReturnType<RascunhoTransacaoService['criar']>;

  obter(geracao: number) {
    const atual = this.atual;
    if (
      !atual ||
      atual.geracao !== geracao ||
      (!atual.formulario.dirty && !atual.salvando() && !atual.removendo())
    ) {
      this.atual = this.criar(geracao);
      return this.atual;
    }
    return atual;
  }

  private criar(geracao: number) {
    return {
      geracao,
      formulario: criarFormularioTransacao(this.fb),
      editandoId: signal<string | null>(null),
      salvando: signal(false),
      removendo: signal(false),
    };
  }
}
