import type { CondicoesGastoFixo, GastoFixo } from '../../shared/models/gasto-fixo.model';
import type { SqliteClient } from '../persistence/sqlite/sqlite-client';
import type { ComandoSql, LinhaSql } from '../persistence/sqlite/sqlite-protocol.model';
import { paraCentavos, paraReais } from '../../shared/utils/monetario.util';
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
    const historico = await this.cliente.consultar({
      sql: 'SELECT * FROM gastos_fixos_historico ORDER BY vigente_ate',
      parametros: [],
    });
    const porFixo = new Map<string, CondicoesGastoFixo[]>();
    for (const linha of historico) {
      const id = lerTexto(linha, 'fixo_id');
      const versoes = porFixo.get(id) ?? [];
      versoes.push(this.mapearCondicoes(linha));
      porFixo.set(id, versoes);
    }
    return linhas.map((linha) => {
      const id = lerTexto(linha, 'id');
      return { ...this.mapearCondicoes(linha), id, historico: porFixo.get(id) };
    });
  }

  async salvar(registro: GastoFixo, anterior?: CondicoesGastoFixo): Promise<void> {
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
    const comandos: ComandoSql[] = [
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
    ];
    if (anterior) {
      comandos.push({
        sql: `INSERT INTO gastos_fixos_historico
          (fixo_id, descricao, valor_centavos, dia_vencimento, categoria, metodo_pagamento, vigente_ate, vigente_desde)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        parametros: [
          registro.id,
          anterior.descricao,
          paraCentavos(anterior.valor),
          anterior.diaVencimento,
          anterior.categoria,
          anterior.metodoPagamento,
          anterior.vigenteAte ?? null,
          anterior.vigenteDesde ?? null,
        ],
      });
    }
    await this.cliente.executar(comandos);
  }

  async remover(id: string): Promise<void> {
    await this.cliente.executar([
      { sql: 'DELETE FROM gastos_fixos WHERE id = ?', parametros: [id] },
    ]);
  }

  private mapearCondicoes(linha: LinhaSql): CondicoesGastoFixo {
    return {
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
