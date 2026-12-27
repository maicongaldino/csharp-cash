export interface SessaoRespostaDto {
  readonly usuario: string;
  readonly nome?: string | null;
  readonly antiforgery: string | null;
}

export interface ConfiguracaoAuthDto {
  readonly googleHabilitado: boolean;
  readonly turnstileSiteKey: string | null;
}

export interface PerfilRespostaDto {
  readonly nome: string | null;
}

export interface PlanoContaDto {
  readonly id: string;
  readonly versao: number;
  readonly rendaCentavos: number;
  readonly guardadoCentavos: number;
  readonly objetivoCentavos: number;
  readonly percentual: number;
  readonly nomeObjetivo: string;
}

export interface CartaoContaDto {
  readonly id: string;
  readonly versao: number;
  readonly nome: string;
  readonly arquivado: boolean;
  readonly limiteCentavos: number | null;
}

export interface FixoContaDto {
  readonly id: string;
  readonly versao: number;
  readonly descricao: string;
  readonly categoria: string;
  readonly dia: number;
  readonly centavos: number;
  readonly inicio: string;
  readonly fim: string | null;
}

export interface CadastrosContaDto {
  readonly geracao: string;
  readonly revisao: number;
  readonly planejamento: PlanoContaDto | null;
  readonly cartoes: readonly CartaoContaDto[];
  readonly condicoes: readonly FixoContaDto[];
}

export interface MovimentoDto {
  readonly id: string;
  readonly versao: number;
  readonly tipo: 'receita' | 'despesa';
  readonly descricao: string;
  readonly categoria: string;
  readonly centavos: number;
  readonly data: string;
  readonly meio: 'pix' | 'dinheiro' | 'cartao';
  readonly cartao: string | null;
  readonly fixo: string | null;
  readonly competencia: string | null;
}

export interface HistoricoDto {
  readonly geracao: string;
  readonly revisao: number;
  readonly receitasCentavos: number;
  readonly despesasCentavos: number;
  readonly quantidade: number;
  readonly itens: readonly MovimentoDto[];
}

export interface ReciboDto {
  readonly id: string;
  readonly versao: number;
  readonly revisao: number;
}

export interface AvisoTempoRealDto {
  readonly nome: string;
  readonly versao: number;
  readonly id: string;
  readonly geracao: string;
  readonly revisao: number;
}

export interface SalvarCartaoDto {
  readonly chave: string;
  readonly id: string;
  readonly versaoEsperada: number;
  readonly nome: string;
  readonly arquivado: boolean;
  readonly limiteCentavos: number | null;
}

export interface SalvarPlanoDto {
  readonly chave: string;
  readonly id: string;
  readonly versaoEsperada: number;
  readonly rendaCentavos: number;
  readonly guardadoCentavos: number;
  readonly objetivoCentavos: number;
  readonly percentual: number;
  readonly nomeObjetivo: string;
}

export interface SalvarFixoDto {
  readonly chave: string;
  readonly id: string;
  readonly versaoEsperada: number;
  readonly descricao: string;
  readonly categoria: string;
  readonly dia: number;
  readonly centavos: number;
  readonly inicio: string;
  readonly fim: string | null;
}

export interface RegistrarPagamentoDto {
  readonly chave: string;
  readonly id: string;
  readonly fixo: string;
  readonly versaoEsperada: number;
  readonly competencia: string;
  readonly meio: 'pix' | 'dinheiro' | 'cartao';
  readonly data: string | null;
  readonly cartao: string | null;
}

export interface RegistrarTransacaoDto {
  readonly chave: string;
  readonly id: string;
  readonly versaoEsperada: number;
  readonly tipo: 'receita' | 'despesa';
  readonly descricao: string;
  readonly categoria: string;
  readonly centavos: number;
  readonly meio: 'pix' | 'dinheiro' | 'cartao';
  readonly data: string | null;
  readonly cartao: string | null;
}
