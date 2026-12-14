import type { ConfigUsuario } from '../../shared/models/config-usuario.model';
import { normalizarNomeObjetivo } from '../../shared/utils/nome-objetivo.util';
import { normalizarValor } from '../../shared/utils/monetario.util';

/** Valida e normaliza antes de decidir se existe uma alteração persistível. */
export function prepararAlteracaoConfiguracao(
  atual: ConfigUsuario,
  parcial: Partial<ConfigUsuario>,
): ConfigUsuario | null {
  const atualizado = { ...atual, ...parcial };
  atualizado.rendaMensal = normalizarValor(atualizado.rendaMensal);
  atualizado.dinheiroGuardadoAtual = normalizarValor(atualizado.dinheiroGuardadoAtual);
  atualizado.objetivoFinanceiro = normalizarValor(atualizado.objetivoFinanceiro);
  atualizado.nomeObjetivoFinanceiro = normalizarNomeObjetivo(atualizado.nomeObjetivoFinanceiro);
  const meta = atualizado.metaEconomiaPorcentagem;
  if (!Number.isFinite(meta) || meta < 0 || meta > 100) {
    throw new Error('Meta de economia inválida.');
  }
  return atualizado.rendaMensal === atual.rendaMensal &&
    atualizado.dinheiroGuardadoAtual === atual.dinheiroGuardadoAtual &&
    atualizado.objetivoFinanceiro === atual.objetivoFinanceiro &&
    atualizado.nomeObjetivoFinanceiro === atual.nomeObjetivoFinanceiro &&
    meta === atual.metaEconomiaPorcentagem
    ? null
    : atualizado;
}
