import type { AppData } from '../../shared/models/app-data.model';
import type { Cartao } from '../../shared/models/cartao.model';
import type { ConfigUsuario } from '../../shared/models/config-usuario.model';
import type { CondicoesGastoFixo, GastoFixo } from '../../shared/models/gasto-fixo.model';
import type { Transacao } from '../../shared/models/transacao.model';
import { obterAnoMesLocal } from '../../shared/utils/data.util';
import { paraCentavos, paraReais } from '../../shared/utils/monetario.util';
import type {
  CadastrosContaDto,
  CartaoContaDto,
  FixoContaDto,
  MovimentoDto,
  PlanoContaDto,
  RegistrarPagamentoDto,
  RegistrarTransacaoDto,
  SalvarCartaoDto,
  SalvarFixoDto,
  SalvarPlanoDto,
} from './contratos-api';

const PALETA_CARTOES = ['#7c3aed', '#2563eb', '#0891b2', '#059669', '#d97706', '#db2777'] as const;

export interface MapaVersoesConta {
  planoId: string | null;
  planoVersao: number;
  cartoes: Map<string, number>;
  fixos: Map<string, number>;
}

export function criarConfigVazia(): ConfigUsuario {
  return {
    rendaMensal: 0,
    metaEconomiaPorcentagem: 10,
    dinheiroGuardadoAtual: 0,
    objetivoFinanceiro: 0,
    nomeObjetivoFinanceiro: '',
  };
}

export function criarDadosVazios(): AppData {
  return {
    transacoes: [],
    fixos: [],
    cartoes: [],
    config: criarConfigVazia(),
  };
}

export function competenciaParaDataApi(competencia: string): string {
  return `${competencia}-01`;
}

export function dataApiParaCompetencia(data: string): string {
  return data.slice(0, 7);
}

function mesAnterior(competencia: string): string {
  const [anoTexto, mesTexto] = competencia.split('-');
  const ano = Number(anoTexto);
  const mes = Number(mesTexto);
  if (mes <= 1) return `${ano - 1}-12`;
  return `${ano}-${String(mes - 1).padStart(2, '0')}`;
}

function corDeterministicaCartao(id: string): string {
  let soma = 0;
  for (let i = 0; i < id.length; i++) {
    soma = (soma * 31 + id.charCodeAt(i)) >>> 0;
  }
  return PALETA_CARTOES[soma % PALETA_CARTOES.length];
}

export function meioParaApi(metodoPagamento: string): {
  meio: 'pix' | 'dinheiro' | 'cartao';
  cartao: string | null;
} {
  if (metodoPagamento === 'PIX') return { meio: 'pix', cartao: null };
  if (metodoPagamento === 'DINHEIRO') return { meio: 'dinheiro', cartao: null };
  return { meio: 'cartao', cartao: metodoPagamento };
}

export function meioDaApi(
  meio: 'pix' | 'dinheiro' | 'cartao',
  cartao: string | null,
): Transacao['metodoPagamento'] {
  if (meio === 'pix') return 'PIX';
  if (meio === 'dinheiro') return 'DINHEIRO';
  return cartao ?? 'PIX';
}

function mapearPlano(plano: PlanoContaDto | null): ConfigUsuario {
  if (!plano) return criarConfigVazia();
  return {
    rendaMensal: paraReais(plano.rendaCentavos),
    metaEconomiaPorcentagem: plano.percentual,
    dinheiroGuardadoAtual: paraReais(plano.guardadoCentavos),
    objetivoFinanceiro: paraReais(plano.objetivoCentavos),
    nomeObjetivoFinanceiro: plano.nomeObjetivo,
  };
}

function mapearCartoes(
  cartoes: readonly CartaoContaDto[],
  coresMemoria: ReadonlyMap<string, string>,
): Cartao[] {
  return cartoes.map((cartao) => ({
    id: cartao.id,
    nome: cartao.nome,
    arquivado: cartao.arquivado,
    limite: cartao.limiteCentavos === null ? undefined : paraReais(cartao.limiteCentavos),
    cor: coresMemoria.get(cartao.id) ?? corDeterministicaCartao(cartao.id),
  }));
}

function mapearFixos(
  condicoes: readonly FixoContaDto[],
  metodosMemoria: ReadonlyMap<string, string>,
): GastoFixo[] {
  const agrupados = new Map<string, FixoContaDto[]>();
  for (const condicao of condicoes) {
    const lista = agrupados.get(condicao.id);
    if (lista) lista.push(condicao);
    else agrupados.set(condicao.id, [condicao]);
  }

  const resultado: GastoFixo[] = [];
  for (const [id, lista] of agrupados) {
    const ordenadas = [...lista].sort((a, b) => a.inicio.localeCompare(b.inicio));
    const atual = ordenadas[ordenadas.length - 1];
    const metodo = metodosMemoria.get(id) ?? 'PIX';
    const historico: CondicoesGastoFixo[] = [];

    for (let i = 0; i < ordenadas.length - 1; i++) {
      const item = ordenadas[i];
      const proxima = ordenadas[i + 1];
      historico.push({
        descricao: item.descricao,
        categoria: item.categoria,
        diaVencimento: item.dia,
        valor: paraReais(item.centavos),
        metodoPagamento: metodo,
        vigenteDesde: dataApiParaCompetencia(item.inicio),
        vigenteAte: mesAnterior(dataApiParaCompetencia(proxima.inicio)),
      });
    }

    resultado.push({
      id,
      descricao: atual.descricao,
      categoria: atual.categoria,
      diaVencimento: atual.dia,
      valor: paraReais(atual.centavos),
      metodoPagamento: metodo,
      vigenteDesde: dataApiParaCompetencia(atual.inicio),
      vigenteAte: atual.fim ? dataApiParaCompetencia(atual.fim) : undefined,
      historico: historico.length ? historico : undefined,
    });
  }

  return resultado;
}

function mapearMovimentos(movimentos: readonly MovimentoDto[]): Transacao[] {
  return movimentos.map((movimento) => ({
    id: movimento.id,
    descricao: movimento.descricao,
    valor: paraReais(movimento.centavos),
    data: movimento.data,
    tipo: movimento.tipo,
    categoria: movimento.categoria,
    metodoPagamento: meioDaApi(movimento.meio, movimento.cartao),
    origemFixoId: movimento.fixo ?? undefined,
    competenciaFixo: movimento.competencia
      ? dataApiParaCompetencia(movimento.competencia)
      : undefined,
  }));
}

export function mapearEstadoRemoto(
  cadastros: CadastrosContaDto,
  movimentos: readonly MovimentoDto[],
  coresCartao: ReadonlyMap<string, string>,
  metodosFixo: ReadonlyMap<string, string>,
): { dados: AppData; versoes: MapaVersoesConta } {
  const versoesCartoes = new Map<string, number>();
  for (const cartao of cadastros.cartoes) {
    versoesCartoes.set(cartao.id, cartao.versao);
  }

  const versoesFixos = new Map<string, number>();
  for (const condicao of cadastros.condicoes) {
    versoesFixos.set(condicao.id, condicao.versao);
  }

  return {
    dados: {
      config: mapearPlano(cadastros.planejamento),
      cartoes: mapearCartoes(cadastros.cartoes, coresCartao),
      fixos: mapearFixos(cadastros.condicoes, metodosFixo),
      transacoes: mapearMovimentos(movimentos),
    },
    versoes: {
      planoId: cadastros.planejamento?.id ?? null,
      planoVersao: cadastros.planejamento?.versao ?? 0,
      cartoes: versoesCartoes,
      fixos: versoesFixos,
    },
  };
}

export function criarPayloadCartao(
  cartao: Cartao,
  versaoEsperada: number,
  chave: string,
): SalvarCartaoDto {
  return {
    chave,
    id: cartao.id,
    versaoEsperada,
    nome: cartao.nome.trim(),
    arquivado: Boolean(cartao.arquivado),
    limiteCentavos: cartao.limite === undefined ? null : paraCentavos(cartao.limite),
  };
}

export function criarPayloadPlano(
  config: ConfigUsuario,
  id: string,
  versaoEsperada: number,
  chave: string,
): SalvarPlanoDto {
  return {
    chave,
    id,
    versaoEsperada,
    rendaCentavos: paraCentavos(config.rendaMensal),
    guardadoCentavos: paraCentavos(config.dinheiroGuardadoAtual),
    objetivoCentavos: paraCentavos(config.objetivoFinanceiro),
    percentual: config.metaEconomiaPorcentagem,
    nomeObjetivo: config.nomeObjetivoFinanceiro.trim(),
  };
}

export function criarPayloadFixo(
  fixo: GastoFixo,
  versaoEsperada: number,
  chave: string,
): SalvarFixoDto {
  const inicio = fixo.vigenteDesde ?? obterAnoMesLocal();
  return {
    chave,
    id: fixo.id,
    versaoEsperada,
    descricao: fixo.descricao.trim(),
    categoria: fixo.categoria,
    dia: fixo.diaVencimento,
    centavos: paraCentavos(fixo.valor),
    inicio: competenciaParaDataApi(inicio),
    fim: fixo.vigenteAte ? competenciaParaDataApi(fixo.vigenteAte) : null,
  };
}

export function criarPayloadPagamento(
  transacao: Transacao,
  versaoFixo: number,
  chave: string,
): RegistrarPagamentoDto {
  const { meio, cartao } = meioParaApi(transacao.metodoPagamento);
  return {
    chave,
    id: transacao.id,
    fixo: transacao.origemFixoId!,
    versaoEsperada: versaoFixo,
    competencia: competenciaParaDataApi(transacao.competenciaFixo ?? transacao.data.slice(0, 7)),
    meio,
    data: transacao.data,
    cartao,
  };
}

export function criarPayloadTransacao(transacao: Transacao, chave: string): RegistrarTransacaoDto {
  const { meio, cartao } = meioParaApi(transacao.metodoPagamento);
  return {
    chave,
    id: transacao.id,
    versaoEsperada: 0,
    tipo: transacao.tipo,
    descricao: transacao.descricao.trim(),
    categoria: transacao.categoria,
    centavos: paraCentavos(transacao.valor),
    meio,
    data: transacao.data,
    cartao,
  };
}
