import { DestroyRef, Injectable, effect, inject, signal } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import type { Subscription } from 'rxjs';
import { AppStateService } from '../../../core/services/app-state.service';
import { criarProtecaoSaida } from '../../../core/utils/protecao-saida.util';
import { criarFormularioTransacao } from './transacoes.form';

/** Mantém o formulário em memória entre navegações da mesma base. */
@Injectable({ providedIn: 'root' })
export class RascunhoTransacaoService {
  private readonly fb = inject(FormBuilder);
  private readonly estado = inject(AppStateService);
  private readonly atual = signal<ReturnType<RascunhoTransacaoService['criar']> | undefined>(
    undefined,
  );
  private readonly protecao = criarProtecaoSaida();
  private eventos?: Subscription;

  constructor() {
    // A proteção permanece ativa mesmo fora da rota de Transações.
    effect(() => this.sincronizarProtecao());
    inject(DestroyRef).onDestroy(() => {
      this.eventos?.unsubscribe();
      this.protecao.destruir();
    });
  }

  obter(geracao: number) {
    const atual = this.atual();
    if (
      !atual ||
      atual.geracao !== geracao ||
      (!atual.formulario.dirty && !atual.salvando() && !atual.removendo())
    ) {
      const novo = this.criar(geracao);
      this.eventos?.unsubscribe();
      this.atual.set(novo);
      this.eventos = novo.formulario.events.subscribe(() => this.sincronizarProtecao());
      this.sincronizarProtecao();
      return novo;
    }
    return atual;
  }

  private sincronizarProtecao(): void {
    const atual = this.atual();
    const mesmaBase = atual?.geracao === this.estado.geracaoDados();
    // Não deixar os signals de operação atrás da leitura não reativa de dirty.
    const salvando = atual?.salvando() ?? false;
    const removendo = atual?.removendo() ?? false;
    this.protecao.atualizar(
      !!atual && mesmaBase && (atual.formulario.dirty || salvando || removendo),
    );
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
