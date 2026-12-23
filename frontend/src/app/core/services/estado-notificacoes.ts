/** Metadados locais: não armazena descrições, valores ou identificadores financeiros em claro. */
export interface RegistroNotificacao {
  chave: string;
  lida: boolean;
  ativa: boolean;
  categoria: string;
  ultimaOcorrencia: number;
}

const RETENCAO = 30 * 24 * 60 * 60 * 1000;

/** Projeção explícita para impedir campos adicionais de chegarem ao armazenamento. */
export function metadadosNotificacao(item: RegistroNotificacao): RegistroNotificacao {
  return {
    chave: item.chave,
    categoria: item.categoria,
    ativa: item.ativa,
    lida: item.lida,
    ultimaOcorrencia: item.ultimaOcorrencia,
  };
}

export function reconciliarNotificacoes(
  anteriores: readonly RegistroNotificacao[],
  atuais: readonly Pick<RegistroNotificacao, 'chave' | 'categoria'>[],
  agora: number,
): RegistroNotificacao[] {
  const mapa = new Map(anteriores.map((item) => [item.chave, item]));
  const ativos = atuais.map((item) => {
    const anterior = mapa.get(item.chave);
    mapa.delete(item.chave);
    return {
      chave: item.chave,
      categoria: item.categoria,
      ativa: true,
      lida: anterior?.ativa ? anterior.lida : false,
      ultimaOcorrencia: anterior?.ativa ? anterior.ultimaOcorrencia : agora,
    };
  });
  const historico = [...mapa.values()]
    .map((item) => ({
      ...metadadosNotificacao(item),
      ativa: false,
      ultimaOcorrencia: item.ativa ? agora : item.ultimaOcorrencia,
    }))
    .filter((item) => agora - item.ultimaOcorrencia <= RETENCAO);
  return [...ativos, ...historico.sort((a, b) => b.ultimaOcorrencia - a.ultimaOcorrencia)].slice(
    0,
    100,
  );
}
