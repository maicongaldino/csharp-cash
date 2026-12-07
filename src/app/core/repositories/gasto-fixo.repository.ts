import type { GastoFixo } from '../../shared/models/gasto-fixo.model';
import type { SqliteClient } from '../persistence/sqlite/sqlite-client';
import type { LinhaSql } from '../persistence/sqlite/sqlite-protocol.model';
import { paraCentavos, paraReais } from './conversao-monetaria';
import { lerNumero, lerTexto } from './leitura-sql';
import {
  competenciaValida,
  diaVencimentoValido,
  textoFinanceiroValido,
  valorMonetarioValido,
} from '../../shared/utils/validacao-financeira.util';

export class GastoFixoRepository {
  constructor(private readonly cliente: SqliteClient) {}

  async listar(): Promise<GastoFixo[]> {
    const linhas = await this.cliente.consultar({
      sql: 'SELECT * FROM gastos_fixos ORDER BY rowid DESC',
      parametros: [],
    });
    return linhas.map((linha) => this.mapear(linha));
  }

  async salvar(registro: GastoFixo): Promise<void> {
    if (
      !textoFinanceiroValido(registro.descricao, 2) ||
      !textoFinanceiroValido(registro.id) ||
      !textoFinanceiroValido(registro.categoria) ||
      !textoFinanceiroValido(registro.metodoPagamento)
    ) {
      throw new Error('Descrição, categoria ou forma de pagamento inválida.');
    }
    if (
      !valorMonetarioValido(registro.valor, 1) ||
      !diaVencimentoValido(registro.diaVencimento) ||
      (registro.vigenteAte !== undefined && !competenciaValida(registro.vigenteAte)) ||
      (registro.vigenteDesde !== undefined && !competenciaValida(registro.vigenteDesde)) ||
      (!!registro.vigenteDesde &&
        !!registro.vigenteAte &&
        registro.vigenteDesde > registro.vigenteAte)
    ) {
      throw new Error('Valor, vencimento ou competência inválida.');
    }
    await this.cliente.executar([
      {
        sql: `INSERT INTO gastos_fixos (id, descricao, valor_centavos, dia_vencimento, categoria, metodo_pagamento, vigente_ate, vigente_desde)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            descricao = excluded.descricao,
            valor_centavos = excluded.valor_centavos,
            dia_vencimento = excluded.dia_vencimento,
            categoria = excluded.categoria,
            metodo_pagamento = excluded.metodo_pagamento,
            vigente_ate = excluded.vigente_ate,
            vigente_desde = excluded.vigente_desde`,
        parametros: [
          registro.id,
          registro.descricao,
          paraCentavos(registro.valor),
          registro.diaVencimento,
          registro.categoria,
          registro.metodoPagamento,
          registro.vigenteAte ?? null,
          registro.vigenteDesde ?? null,
        ],
      },
    ]);
  }

  async remover(id: string): Promise<void> {
    await this.cliente.executar([
      { sql: 'DELETE FROM gastos_fixos WHERE id = ?', parametros: [id] },
    ]);
  }

  private mapear(linha: LinhaSql): GastoFixo {
    return {
      id: lerTexto(linha, 'id'),
      descricao: lerTexto(linha, 'descricao'),
      valor: paraReais(lerNumero(linha, 'valor_centavos')),
      diaVencimento: lerNumero(linha, 'dia_vencimento'),
      categoria: lerTexto(linha, 'categoria'),
      metodoPagamento: lerTexto(linha, 'metodo_pagamento'),
      vigenteAte: linha['vigente_ate'] === null ? undefined : lerTexto(linha, 'vigente_ate'),
      vigenteDesde: linha['vigente_desde'] === null ? undefined : lerTexto(linha, 'vigente_desde'),
    };
  }
}
