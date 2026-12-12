import { competenciaDoPagamento } from '../../shared/utils/vigencia-fixo.util';
import { CarteiraService } from './carteira.service';
import { Injectable, signal } from '@angular/core';
import { Transacao } from '../../shared/models/transacao.model';

import { SqliteService } from '../persistence/sqlite/sqlite.service';
import { normalizarValor } from '../repositories/conversao-monetaria';

@Injectable({ providedIn: 'root' })
export class TransacoesService {
  constructor(
    private readonly sqlite: SqliteService,
    private readonly carteira: CarteiraService,
  ) {}

  private fila = Promise.resolve();
  private readonly _transacoes = signal<Transacao[]>([]);

  readonly transacoes = this._transacoes.asReadonly();

  adicionar(transacao: Omit<Transacao, 'id' | 'tipo'>): Promise<void> {
    return this.executar(async () => {
      const registro: Transacao = {
        ...transacao,
        id: crypto.randomUUID(),
        tipo: 'despesa',
        valor: normalizarValor(transacao.valor),
      };
      if (registro.origemFixoId && !registro.competenciaFixo) {
        throw new Error('Informe a competência do pagamento recorrente.');
      }
      this.validarOrigemFixa(registro);
      await this.carteira.aguardarPendencias();
      if (!this.carteira.metodoDisponivel(registro.metodoPagamento)) {
        throw new Error('Selecione uma forma de pagamento disponível.');
      }
      await this.sqlite.obterRepositories().transacoes.salvar(registro);
      this._transacoes.update((lista) => [registro, ...lista]);
    });
  }

  remover(id: string): Promise<void> {
    return this.executar(async () => {
      await this.sqlite.obterRepositories().transacoes.remover(id);
      this._transacoes.update((lista) => lista.filter((registro) => registro.id !== id));
    });
  }

  set(lista: Transacao[]) {
    this._transacoes.set(lista);
  }

  atualizar(id: string, parcial: Partial<Omit<Transacao, 'id'>>): Promise<void> {
    return this.executar(async () => {
      const atual = this._transacoes().find((registro) => registro.id === id);
      if (!atual) throw new Error('Registro não encontrado.');
      const atualizado = { ...atual, ...parcial, id };
      // Corrigir a data de um lançamento legado não muda sua competência original.
      if (atual.origemFixoId && atualizado.data !== atual.data && !atualizado.competenciaFixo) {
        atualizado.competenciaFixo = competenciaDoPagamento(atual);
      }
      atualizado.valor = normalizarValor(atualizado.valor);
      this.validarOrigemFixa(atualizado);
      await this.carteira.aguardarPendencias();
      if (
        atualizado.metodoPagamento !== atual.metodoPagamento &&
        !this.carteira.metodoDisponivel(atualizado.metodoPagamento)
      ) {
        throw new Error('Selecione uma forma de pagamento disponível.');
      }
      await this.sqlite.obterRepositories().transacoes.salvar(atualizado);
      this._transacoes.update((lista) =>
        lista.map((registro) => (registro.id === id ? atualizado : registro)),
      );
    });
  }

  private validarOrigemFixa(registro: Transacao): void {
    if (
      registro.origemFixoId &&
      this._transacoes().some(
        (t) =>
          t.id !== registro.id &&
          t.origemFixoId === registro.origemFixoId &&
          competenciaDoPagamento(t) === competenciaDoPagamento(registro),
      )
    ) {
      throw new Error('Este gasto fixo já foi lançado neste mês.');
    }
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
