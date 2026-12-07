import { Injectable, computed, signal } from '@angular/core';
import { Cartao } from '../../shared/models/cartao.model';

import { SqliteService } from '../persistence/sqlite/sqlite.service';
import { normalizarValor } from '../repositories/conversao-monetaria';

@Injectable({ providedIn: 'root' })
export class CarteiraService {
  constructor(private readonly sqlite: SqliteService) {}

  private fila = Promise.resolve();
  private readonly _cartoes = signal<Cartao[]>([]);

  readonly cartoes = this._cartoes.asReadonly();
  readonly cartoesAtivos = computed(() => this._cartoes().filter((cartao) => !cartao.arquivado));
  private readonly nomesPorId = computed(
    () => new Map(this._cartoes().map((cartao) => [cartao.id, cartao.nome])),
  );

  adicionar(cartao: Omit<Cartao, 'id'>): Promise<void> {
    return this.executar(async () => {
      const registro: Cartao = {
        ...cartao,
        id: crypto.randomUUID(),
        arquivado: false,
        limite: cartao.limite === undefined ? undefined : normalizarValor(cartao.limite),
      };
      await this.sqlite.obterRepositories().cartoes.salvar(registro);
      this._cartoes.update((lista) => [registro, ...lista]);
    });
  }

  definirArquivamento(id: string, arquivado: boolean): Promise<void> {
    return this.executar(async () => {
      if (!this._cartoes().some((registro) => registro.id === id)) {
        throw new Error('Cartão não encontrado.');
      }
      await this.sqlite.obterRepositories().cartoes.definirArquivamento(id, arquivado);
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
    return this.executar(async () => {
      const atual = this._cartoes().find((registro) => registro.id === id);
      if (!atual) throw new Error('Registro não encontrado.');
      const atualizado = { ...atual, ...parcial, id };
      if (atualizado.limite !== undefined) atualizado.limite = normalizarValor(atualizado.limite);
      await this.sqlite.obterRepositories().cartoes.salvar(atualizado);
      this._cartoes.update((lista) =>
        lista.map((registro) => (registro.id === id ? atualizado : registro)),
      );
    });
  }

  aguardarPendencias(): Promise<void> {
    return this.fila;
  }

  private executar(operacao: () => Promise<void>): Promise<void> {
    const resultado = this.fila.then(operacao);
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }
}
