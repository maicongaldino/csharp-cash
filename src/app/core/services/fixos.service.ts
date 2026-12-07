import { obterAnoMesLocal } from '../../shared/utils/data.util';
import { CarteiraService } from './carteira.service';
import {
  competenciaDoPagamento,
  fixoNaCompetencia,
  prepararVersaoFixo,
} from '../../shared/utils/vigencia-fixo.util';
import { Injectable, signal } from '@angular/core';
import { CondicoesGastoFixo, GastoFixo } from '../../shared/models/gasto-fixo.model';
import { Transacao } from '../../shared/models/transacao.model';
import { GastoFixoStatus } from '../models/gasto-fixo-status.model';

import { SqliteService } from '../persistence/sqlite/sqlite.service';
import { normalizarValor, somarValores } from '../repositories/conversao-monetaria';

@Injectable({ providedIn: 'root' })
export class FixosService {
  constructor(
    private readonly sqlite: SqliteService,
    private readonly carteira: CarteiraService,
  ) {}

  private fila = Promise.resolve();
  private readonly _fixos = signal<GastoFixo[]>([]);

  readonly fixos = this._fixos.asReadonly();

  adicionar(fixo: CondicoesGastoFixo): Promise<void> {
    return this.executar(async () => {
      const registro: GastoFixo = {
        ...fixo,
        id: crypto.randomUUID(),
        vigenteDesde: fixo.vigenteDesde ?? obterAnoMesLocal(),
        valor: normalizarValor(fixo.valor),
      };
      await this.carteira.aguardarPendencias();
      if (!this.carteira.metodoDisponivel(registro.metodoPagamento)) {
        throw new Error('Selecione uma forma de pagamento disponível.');
      }
      await this.sqlite.obterRepositories().fixos.salvar(registro);
      this._fixos.update((lista) => [registro, ...lista]);
    });
  }

  remover(id: string): Promise<void> {
    return this.executar(async () => {
      if (this._fixos().find((registro) => registro.id === id)?.historico?.length) {
        throw new Error('Encerre a recorrência para preservar as versões anteriores.');
      }
      await this.sqlite.obterRepositories().fixos.remover(id);
      this._fixos.update((lista) => lista.filter((registro) => registro.id !== id));
    });
  }

  total(): number {
    return this.totalNoMes(obterAnoMesLocal());
  }

  totalNoMes(anoMes: string): number {
    return somarValores(this._fixos().map((f) => fixoNaCompetencia(f, anoMes)?.valor ?? 0));
  }

  comStatus(transacoes: Transacao[], anoMes: string): GastoFixoStatus[] {
    const pagosPorId = new Set<string>();
    for (const transacao of transacoes) {
      if (transacao.origemFixoId && competenciaDoPagamento(transacao) === anoMes) {
        pagosPorId.add(transacao.origemFixoId);
      }
    }
    const resultado: GastoFixoStatus[] = [];
    for (const fixo of this._fixos()) {
      const versao = fixoNaCompetencia(fixo, anoMes);
      if (versao) resultado.push({ ...versao, pagoEsteMes: pagosPorId.has(fixo.id) });
    }
    return resultado;
  }

  set(lista: GastoFixo[]) {
    this._fixos.set(lista);
  }

  atualizar(id: string, condicoes: CondicoesGastoFixo, competencia: string): Promise<void> {
    return this.executar(async () => {
      const atual = this._fixos().find((registro) => registro.id === id);
      if (!atual) throw new Error('Registro não encontrado.');
      const { atualizado, anterior } = prepararVersaoFixo(atual, condicoes, competencia);
      atualizado.valor = normalizarValor(atualizado.valor);
      await this.carteira.aguardarPendencias();
      if (
        atualizado.metodoPagamento !== atual.metodoPagamento &&
        !this.carteira.metodoDisponivel(atualizado.metodoPagamento)
      ) {
        throw new Error('Selecione uma forma de pagamento disponível.');
      }
      await this.sqlite.obterRepositories().fixos.salvar(atualizado, anterior);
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
