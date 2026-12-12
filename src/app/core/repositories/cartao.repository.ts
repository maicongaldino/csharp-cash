import type { Cartao } from '../../shared/models/cartao.model';
import type { SqliteClient } from '../persistence/sqlite/sqlite-client';
import type { LinhaSql } from '../persistence/sqlite/sqlite-protocol.model';
import { paraCentavos, paraReais } from '../../shared/utils/monetario.util';
import { lerNumero, lerTexto } from './leitura-sql';
import {
  textoFinanceiroValido,
  valorMonetarioValido,
} from '../../shared/utils/validacao-financeira.util';

export class CartaoRepository {
  constructor(private readonly cliente: SqliteClient) {}

  async listar(): Promise<Cartao[]> {
    const linhas = await this.cliente.consultar({
      sql: 'SELECT * FROM cartoes ORDER BY rowid DESC',
      parametros: [],
    });
    return linhas.map((linha) => this.mapear(linha));
  }

  async salvar(registro: Cartao): Promise<void> {
    if (
      !textoFinanceiroValido(registro.id) ||
      !textoFinanceiroValido(registro.nome, 2) ||
      !textoFinanceiroValido(registro.cor) ||
      (registro.limite !== undefined && !valorMonetarioValido(registro.limite))
    ) {
      throw new Error('Nome, cor ou limite do cartão inválido.');
    }
    await this.cliente.executar([
      {
        sql: `INSERT INTO cartoes (id, nome, limite_centavos, cor, arquivado)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            nome = excluded.nome,
            limite_centavos = excluded.limite_centavos,
            cor = excluded.cor,
            arquivado = excluded.arquivado`,
        parametros: [
          registro.id,
          registro.nome,
          registro.limite === undefined ? null : paraCentavos(registro.limite),
          registro.cor,
          registro.arquivado ? 1 : 0,
        ],
      },
    ]);
  }

  async definirArquivamento(id: string, arquivado: boolean): Promise<void> {
    await this.cliente.executar([
      { sql: 'UPDATE cartoes SET arquivado = ? WHERE id = ?', parametros: [arquivado ? 1 : 0, id] },
    ]);
  }

  private mapear(linha: LinhaSql): Cartao {
    return {
      id: lerTexto(linha, 'id'),
      nome: lerTexto(linha, 'nome'),
      limite:
        linha['limite_centavos'] === null
          ? undefined
          : paraReais(lerNumero(linha, 'limite_centavos')),
      cor: lerTexto(linha, 'cor'),
      arquivado: lerNumero(linha, 'arquivado') === 1,
    };
  }
}
