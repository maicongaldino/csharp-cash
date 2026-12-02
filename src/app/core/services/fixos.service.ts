import { Injectable, signal, computed } from '@angular/core';
import { GastoFixo } from '../../shared/models/gasto-fixo.model';
import { Transacao } from '../../shared/models/transacao.model';
import { GastoFixoStatus } from '../models/gasto-fixo-status.model';

import { SqliteService } from '../persistence/sqlite/sqlite.service';
import { normalizarValor, somarValores } from '../repositories/conversao-monetaria';

@Injectable({ providedIn: 'root' })
export class FixosService {
  constructor(private readonly sqlite: SqliteService) {}

  private fila = Promise.resolve();
  private readonly _fixos = signal<GastoFixo[]>([]);

  readonly fixos = computed(() => this._fixos());

  adicionar(fixo: Omit<GastoFixo, 'id'>): Promise<void> {
    return this.executar(async () => {
      const registro: GastoFixo = {
        ...fixo,
        id: crypto.randomUUID(),
        valor: normalizarValor(fixo.valor),
      };
      await this.sqlite.obterRepositories().fixos.salvar(registro);
      this._fixos.update((lista) => [registro, ...lista]);
    });
  }

  remover(id: string): Promise<void> {
    return this.executar(async () => {
      await this.sqlite.obterRepositories().fixos.remover(id);
      this._fixos.update((lista) => lista.filter((registro) => registro.id !== id));
    });
  }

  total(): number {
    return somarValores(this._fixos().map((f) => f.valor));
  }

  totalNoMes(anoMes: string): number {
    return somarValores(
      this._fixos()
        .filter((f) => this.isAtivoNoMes(f, anoMes))
        .map((f) => f.valor),
    );
  }

  comStatus(transacoesMes: Transacao[], anoMes: string): GastoFixoStatus[] {
    const pagosPorId = new Set(
      transacoesMes.filter((t) => t.origemFixoId).map((t) => t.origemFixoId as string),
    );
    return this._fixos()
      .filter((f) => this.isAtivoNoMes(f, anoMes))
      .map((f) => ({ ...f, pagoEsteMes: pagosPorId.has(f.id) }));
  }

  set(lista: GastoFixo[]) {
    this._fixos.set(lista);
  }

  private isAtivoNoMes(f: GastoFixo, anoMes: string): boolean {
    if (!f.vigenteAte) return true;
    return anoMes <= f.vigenteAte;
  }

  atualizar(id: string, parcial: Partial<Omit<GastoFixo, 'id'>>): Promise<void> {
    return this.executar(async () => {
      const atual = this._fixos().find((registro) => registro.id === id);
      if (!atual) throw new Error('Registro não encontrado.');
      const atualizado = { ...atual, ...parcial, id };
      atualizado.valor = normalizarValor(atualizado.valor);
      await this.sqlite.obterRepositories().fixos.salvar(atualizado);
      this._fixos.update((lista) =>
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
