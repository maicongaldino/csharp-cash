import type { Transacao } from '../../shared/models/transacao.model';
import type { SqliteClient } from '../persistence/sqlite/sqlite-client';
import type { LinhaSql } from '../persistence/sqlite/sqlite-protocol.model';
import { paraCentavos, paraReais } from '../../shared/utils/monetario.util';
import { lerNumero, lerTexto } from './leitura-sql';
import {
  competenciaValida,
  dataCivilValida,
  textoFinanceiroValido,
  valorMonetarioValido,
} from '../../shared/utils/validacao-financeira.util';

export class TransacaoRepository {
  constructor(private readonly cliente: SqliteClient) {}

  async listar(): Promise<Transacao[]> {
    const linhas = await this.cliente.consultar({
      sql: 'SELECT * FROM transacoes ORDER BY data DESC, rowid DESC',
      parametros: [],
    });
    return linhas.map((linha) => this.mapear(linha));
  }

  async salvar(registro: Transacao): Promise<void> {
    if (
      !textoFinanceiroValido(registro.descricao, 2) ||
      !textoFinanceiroValido(registro.id) ||
      !textoFinanceiroValido(registro.categoria) ||
      !textoFinanceiroValido(registro.metodoPagamento)
    ) {
      throw new Error('Descrição, categoria ou forma de pagamento inválida.');
    }
    if (!dataCivilValida(registro.data) || !valorMonetarioValido(registro.valor, 1)) {
      throw new Error('Data ou valor da transação inválido.');
    }
    if (
      (registro.tipo !== 'receita' && registro.tipo !== 'despesa') ||
      (registro.origemFixoId !== undefined &&
        (!textoFinanceiroValido(registro.origemFixoId) || registro.tipo !== 'despesa')) ||
      (registro.competenciaFixo !== undefined &&
        (!registro.origemFixoId || !competenciaValida(registro.competenciaFixo)))
    ) {
      throw new Error('Origem ou tipo de transação inválido.');
    }
    await this.cliente.executar([
      {
        sql: `INSERT INTO transacoes (id, descricao, valor_centavos, data, tipo, categoria, metodo_pagamento, origem_fixo_id, competencia_fixo)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            descricao = excluded.descricao,
            valor_centavos = excluded.valor_centavos,
            data = excluded.data,
            tipo = excluded.tipo,
            categoria = excluded.categoria,
            metodo_pagamento = excluded.metodo_pagamento,
            origem_fixo_id = excluded.origem_fixo_id,
            competencia_fixo = excluded.competencia_fixo`,
        parametros: [
          registro.id,
          registro.descricao,
          paraCentavos(registro.valor),
          registro.data,
          registro.tipo,
          registro.categoria,
          registro.metodoPagamento,
          registro.origemFixoId ?? null,
          registro.competenciaFixo ?? null,
        ],
      },
    ]);
  }

  async remover(id: string): Promise<void> {
    await this.cliente.executar([{ sql: 'DELETE FROM transacoes WHERE id = ?', parametros: [id] }]);
  }

  private mapear(linha: LinhaSql): Transacao {
    const tipo = lerTexto(linha, 'tipo');
    if (tipo !== 'receita' && tipo !== 'despesa') {
      throw new Error('Tipo de transação inválido no banco.');
    }
    return {
      id: lerTexto(linha, 'id'),
      descricao: lerTexto(linha, 'descricao'),
      valor: paraReais(lerNumero(linha, 'valor_centavos')),
      data: lerTexto(linha, 'data'),
      tipo: tipo,
      categoria: lerTexto(linha, 'categoria'),
      metodoPagamento: lerTexto(linha, 'metodo_pagamento'),
      origemFixoId:
        linha['origem_fixo_id'] === null ? undefined : lerTexto(linha, 'origem_fixo_id'),
      competenciaFixo:
        linha['competencia_fixo'] === null ? undefined : lerTexto(linha, 'competencia_fixo'),
    };
  }
}
