import type { Cartao } from '../../shared/models/cartao.model';
import type { SqliteClient } from '../persistence/sqlite/sqlite-client';
import type { LinhaSql } from '../persistence/sqlite/sqlite-protocol.model';
import { paraCentavos, paraReais } from './conversao-monetaria';
import { lerNumero, lerTexto } from './leitura-sql';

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
    await this.cliente.executar([
      {
        sql: `INSERT INTO cartoes (id, nome, limite_centavos, cor)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            nome = excluded.nome,
            limite_centavos = excluded.limite_centavos,
            cor = excluded.cor`,
        parametros: [
          registro.id,
          registro.nome,
          registro.limite === undefined ? null : paraCentavos(registro.limite),
          registro.cor,
        ],
      },
    ]);
  }

  async remover(id: string): Promise<void> {
    await this.cliente.executar([{ sql: 'DELETE FROM cartoes WHERE id = ?', parametros: [id] }]);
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
    };
  }
}
