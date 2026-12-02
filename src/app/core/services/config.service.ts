import { Injectable, signal, computed } from '@angular/core';
import { ConfigUsuario } from '../../shared/models/config-usuario.model';

import { SqliteService } from '../persistence/sqlite/sqlite.service';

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
      await this.sqlite.obterRepositories().configuracao.salvar(atualizado);
      this._config.set(atualizado);
    });
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }

  set(valor: ConfigUsuario) {
    this._config.set(valor);
  }
}
