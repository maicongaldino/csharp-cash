import { Injectable, signal, computed } from '@angular/core';
import { Cartao } from '../../shared/models/cartao.model';

import { SqliteService } from '../persistence/sqlite/sqlite.service';

@Injectable({ providedIn: 'root' })
export class CarteiraService {
  constructor(private readonly sqlite: SqliteService) {}

  private fila = Promise.resolve();
  private readonly _cartoes = signal<Cartao[]>([]);

  readonly cartoes = computed(() => this._cartoes());

  adicionar(cartao: Omit<Cartao, 'id'>): Promise<void> {
    return this.executar(async () => {
      const registro: Cartao = { ...cartao, id: crypto.randomUUID() };
      await this.sqlite.obterRepositories().cartoes.salvar(registro);
      this._cartoes.update((lista) => [registro, ...lista]);
    });
  }

  remover(id: string): Promise<void> {
    return this.executar(async () => {
      await this.sqlite.obterRepositories().cartoes.remover(id);
      this._cartoes.update((lista) => lista.filter((registro) => registro.id !== id));
    });
  }

  getNomeMetodo(metodo: string): string {
    if (metodo === 'DINHEIRO') return 'Dinheiro';
    if (metodo === 'PIX') return 'PIX';
    const c = this._cartoes().find((x) => x.id === metodo);
    return c ? c.nome : 'Cartão';
  }

  set(lista: Cartao[]) {
    this._cartoes.set(lista);
  }

  atualizar(id: string, parcial: Partial<Omit<Cartao, 'id'>>): Promise<void> {
    return this.executar(async () => {
      const atual = this._cartoes().find((registro) => registro.id === id);
      if (!atual) throw new Error('Registro não encontrado.');
      const atualizado = { ...atual, ...parcial, id };
      await this.sqlite.obterRepositories().cartoes.salvar(atualizado);
      this._cartoes.update((lista) =>
        lista.map((registro) => (registro.id === id ? atualizado : registro)),
      );
    });
  }

  private executar(operacao: () => Promise<void>): Promise<void> {
    const resultado = this.fila.then(operacao);
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }
}
