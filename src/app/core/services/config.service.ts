import { FilaOperacoes } from '../utils/fila-operacoes';
import { Injectable, signal } from '@angular/core';
import { ConfigUsuario } from '../../shared/models/config-usuario.model';

import { SqliteService } from '../persistence/sqlite/sqlite.service';
import { prepararAlteracaoConfiguracao } from './preparar-alteracao-configuracao';

@Injectable({ providedIn: 'root' })
export class ConfigService {
  constructor(private readonly sqlite: SqliteService) {}

  private readonly fila = new FilaOperacoes();
  private readonly _config = signal<ConfigUsuario>({
    rendaMensal: 0,
    metaEconomiaPorcentagem: 10,
    dinheiroGuardadoAtual: 0,
    objetivoFinanceiro: 0,
    nomeObjetivoFinanceiro: '',
  });

  readonly config = this._config.asReadonly();

  atualizar(valor: Partial<ConfigUsuario>): Promise<void> {
    return this.fila.executar(async () => {
      const atualizado = prepararAlteracaoConfiguracao(this._config(), valor);
      if (!atualizado) return;
      await this.sqlite.obterRepositories().configuracao.salvar(atualizado);
      this._config.set(atualizado);
    });
  }

  aguardarPendencias(): Promise<void> {
    return this.fila.aguardarPendencias();
  }

  set(valor: ConfigUsuario) {
    this._config.set(valor);
  }
}
