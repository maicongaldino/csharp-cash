import type { AppData } from '../../shared/models/app-data.model';
import type { SqliteClient } from '../persistence/sqlite/sqlite-client';
import { CartaoRepository } from './cartao.repository';
import { ConfiguracaoRepository } from './configuracao.repository';
import { GastoFixoRepository } from './gasto-fixo.repository';
import { TransacaoRepository } from './transacao.repository';

/** Carrega o estado financeiro antes de disponibilizar as telas da aplicação. */
export class DadosFinanceirosRepository {
  private readonly cartoes: CartaoRepository;
  private readonly configuracao: ConfiguracaoRepository;
  private readonly fixos: GastoFixoRepository;
  private readonly transacoes: TransacaoRepository;

  constructor(cliente: SqliteClient) {
    this.cartoes = new CartaoRepository(cliente);
    this.configuracao = new ConfiguracaoRepository(cliente);
    this.fixos = new GastoFixoRepository(cliente);
    this.transacoes = new TransacaoRepository(cliente);
  }

  async obter(): Promise<AppData> {
    const [transacoes, fixos, cartoes, config] = await Promise.all([
      this.transacoes.listar(),
      this.fixos.listar(),
      this.cartoes.listar(),
      this.configuracao.obter(),
    ]);

    return { transacoes, fixos, cartoes, config };
  }
}
