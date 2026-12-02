import { Injectable, signal, computed } from '@angular/core';
import { ConfigUsuario } from '../../shared/models/config-usuario.model';

import { SqliteService } from '../persistence/sqlite/sqlite.service';
import { normalizarValor } from '../repositories/conversao-monetaria';

@Injectable({ providedIn: 'root' })
export class ConfigService {
  constructor(private readonly sqlite: SqliteService) {}

  private fila = Promise.resolve();
  private readonly _config = signal<ConfigUsuario>({
    rendaMensal: 0,
    metaEconomiaPorcentagem: 10,
    dinheiroGuardadoAtual: 0,
    objetivoFinanceiro: 0,
  });

  readonly config = computed(() => this._config());

  atualizar(valor: Partial<ConfigUsuario>): Promise<void> {
    const resultado = this.fila.then(async () => {
      const atualizado = { ...this._config(), ...valor };
      atualizado.rendaMensal = normalizarValor(atualizado.rendaMensal);
      atualizado.dinheiroGuardadoAtual = normalizarValor(atualizado.dinheiroGuardadoAtual);
      atualizado.objetivoFinanceiro = normalizarValor(atualizado.objetivoFinanceiro);
      await this.sqlite.obterRepositories().configuracao.salvar(atualizado);
      this._config.set(atualizado);
    });
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }

  aguardarPendencias(): Promise<void> {
    return this.fila;
  }

  set(valor: ConfigUsuario) {
    this._config.set(valor);
  }
}
