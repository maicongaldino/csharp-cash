import { cartaoAtivo } from '../../shared/utils/cartao.util';
import { FilaOperacoes } from '../utils/fila-operacoes';
import { Injectable, computed, signal } from '@angular/core';
import { Cartao } from '../../shared/models/cartao.model';

import { Inject } from '@angular/core';
import { ACESSO_FINANCEIRO, type AcessoFinanceiro } from '../persistence/acesso-financeiro';
import { normalizarValor } from '../../shared/utils/monetario.util';

@Injectable({ providedIn: 'root' })
export class CarteiraService {
  constructor(@Inject(ACESSO_FINANCEIRO) private readonly acesso: AcessoFinanceiro) {}

  private readonly fila = new FilaOperacoes();
  private readonly _cartoes = signal<Cartao[]>([]);

  readonly cartoes = this._cartoes.asReadonly();
  readonly cartoesAtivos = computed(() => this._cartoes().filter(cartaoAtivo));
  private readonly nomesPorId = computed(
    () => new Map(this._cartoes().map((cartao) => [cartao.id, cartao.nome])),
  );

  adicionar(cartao: Omit<Cartao, 'id'>): Promise<void> {
    return this.fila.executar(async () => {
      const registro: Cartao = {
        ...cartao,
        id: crypto.randomUUID(),
        arquivado: false,
        limite: cartao.limite === undefined ? undefined : normalizarValor(cartao.limite),
      };
      await this.acesso.cartoes.salvar(registro);
      this._cartoes.update((lista) => [registro, ...lista]);
    });
  }

  definirArquivamento(id: string, arquivado: boolean): Promise<void> {
    return this.fila.executar(async () => {
      if (!this._cartoes().some((registro) => registro.id === id)) {
        throw new Error('Cartão não encontrado.');
      }
      await this.acesso.cartoes.definirArquivamento(id, arquivado);
      this._cartoes.update((lista) =>
        lista.map((registro) => (registro.id === id ? { ...registro, arquivado } : registro)),
      );
    });
  }

  /** Um vínculo histórico pode permanecer; novos vínculos exigem pagamento disponível. */
  metodoDisponivel(metodo: string): boolean {
    return (
      metodo === 'DINHEIRO' ||
      metodo === 'PIX' ||
      this.cartoesAtivos().some((cartao) => cartao.id === metodo)
    );
  }

  getNomeMetodo(metodo: string): string {
    if (metodo === 'DINHEIRO') return 'Dinheiro';
    if (metodo === 'PIX') return 'PIX';
    return this.nomesPorId().get(metodo) ?? 'Cartão';
  }

  set(lista: Cartao[]) {
    this._cartoes.set(lista);
  }

  atualizar(id: string, parcial: Partial<Omit<Cartao, 'id'>>): Promise<void> {
    return this.fila.executar(async () => {
      const atual = this._cartoes().find((registro) => registro.id === id);
      if (!atual) throw new Error('Registro não encontrado.');
      const atualizado = { ...atual, ...parcial, id };
      if (atualizado.limite !== undefined) atualizado.limite = normalizarValor(atualizado.limite);
      await this.acesso.cartoes.salvar(atualizado);
      this._cartoes.update((lista) =>
        lista.map((registro) => (registro.id === id ? atualizado : registro)),
      );
    });
  }

  aguardarPendencias(): Promise<void> {
    return this.fila.aguardarPendencias();
  }
}
