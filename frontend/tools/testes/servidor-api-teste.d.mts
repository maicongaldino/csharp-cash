export const COOKIE_SESSAO_TESTE: string;
export const SENHA_CONTA_TESTE: string;

export interface EstadoServidorTeste {
  offline: boolean;
  indisponivel: boolean;
}

export interface ServidorTesteAutenticado {
  origem: string;
  estado: EstadoServidorTeste;
  carregarConta: (email: string, dados: unknown) => void;
  fechar: () => void;
}

export function iniciarServidorTesteAutenticado(opcoes?: {
  pastaDist?: string;
  pastaAnterior?: string | null;
  porta?: number;
  cookieHttpLocal?: boolean;
  contasIniciais?: [string, string][];
}): Promise<ServidorTesteAutenticado>;
