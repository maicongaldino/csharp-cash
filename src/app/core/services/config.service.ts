import { Injectable, signal } from '@angular/core';
import { ConfigUsuario } from '../../shared/models/config-usuario.model';

import { SqliteService } from '../persistence/sqlite/sqlite.service';
import { prepararAlteracaoConfiguracao } from './preparar-alteracao-configuracao';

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

  readonly config = this._config.asReadonly();

  atualizar(valor: Partial<ConfigUsuario>): Promise<void> {
    const resultado = this.fila.then(async () => {
      const atualizado = prepararAlteracaoConfiguracao(this._config(), valor);
      if (!atualizado) return;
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
