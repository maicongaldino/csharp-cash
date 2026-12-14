import type { ConfigUsuario } from '../../shared/models/config-usuario.model';
import type { SqliteClient } from '../persistence/sqlite/sqlite-client';
import { paraCentavos, paraReais } from '../../shared/utils/monetario.util';
import { lerNumero, lerTexto } from './leitura-sql';
import { normalizarNomeObjetivo } from '../../shared/utils/nome-objetivo.util';

export class ConfiguracaoRepository {
  constructor(private readonly cliente: SqliteClient) {}

  async obter(): Promise<ConfigUsuario> {
    const [linha] = await this.cliente.consultar({
      sql: "SELECT * FROM configuracoes WHERE id = 'config'",
      parametros: [],
    });
    if (!linha) throw new Error('Configuração financeira não encontrada.');
    return {
      rendaMensal: paraReais(lerNumero(linha, 'renda_mensal_centavos')),
      metaEconomiaPorcentagem: lerNumero(linha, 'meta_economia_porcentagem'),
      dinheiroGuardadoAtual: paraReais(lerNumero(linha, 'dinheiro_guardado_centavos')),
      objetivoFinanceiro: paraReais(lerNumero(linha, 'objetivo_financeiro_centavos')),
      nomeObjetivoFinanceiro: normalizarNomeObjetivo(lerTexto(linha, 'nome_objetivo_financeiro')),
    };
  }

  async salvar(configuracao: ConfigUsuario): Promise<void> {
    if (
      !Number.isFinite(configuracao.metaEconomiaPorcentagem) ||
      configuracao.metaEconomiaPorcentagem < 0 ||
      configuracao.metaEconomiaPorcentagem > 100
    ) {
      throw new Error('Meta de economia inválida.');
    }
    await this.cliente.executar([
      {
        sql: `UPDATE configuracoes SET renda_mensal_centavos = ?,
          meta_economia_porcentagem = ?, dinheiro_guardado_centavos = ?,
          objetivo_financeiro_centavos = ?, nome_objetivo_financeiro = ? WHERE id = 'config'`,
        parametros: [
          paraCentavos(configuracao.rendaMensal),
          configuracao.metaEconomiaPorcentagem,
          paraCentavos(configuracao.dinheiroGuardadoAtual),
          paraCentavos(configuracao.objetivoFinanceiro),
          normalizarNomeObjetivo(configuracao.nomeObjetivoFinanceiro),
        ],
      },
    ]);
  }
}
