/** Catálogo único: preservar identificadores persistidos, nomes e ícones. */
const CATEGORIAS_PADRAO = [
  { valor: 'Alimentacao', rotulo: 'Alimentação', icone: '🍔' },
  { valor: 'Transporte', rotulo: 'Transporte', icone: '🚗' },
  { valor: 'Lazer', rotulo: 'Lazer', icone: '🎉' },
  { valor: 'Saude', rotulo: 'Saúde', icone: '💊' },
  { valor: 'Casa', rotulo: 'Casa', icone: '🏠' },
  { valor: 'Educacao', rotulo: 'Educação', icone: '🎓' },
  { valor: 'Streaming', rotulo: 'Streaming', icone: '📺' },
  { valor: 'Outros', rotulo: 'Outros', icone: '📦' },
  { valor: 'Geral', rotulo: 'Geral', icone: '📦' },
] as const;

export function getIconeCategoria(nome: string): string {
  return CATEGORIAS_PADRAO.find((categoria) => categoria.valor === nome)?.icone ?? '📦';
}

export function getRotuloCategoria(nome: string): string {
  return CATEGORIAS_PADRAO.find((categoria) => categoria.valor === nome)?.rotulo ?? nome;
}

/** Mantém categorias históricas selecionáveis, sem alterar seu identificador no banco. */
export function obterOpcoesCategoria(
  historicas: readonly string[] = [],
  selecionada = '',
): { valor: string; rotulo: string }[] {
  const opcoes = CATEGORIAS_PADRAO.map(({ valor, rotulo }) => ({ valor, rotulo })) as {
    valor: string;
    rotulo: string;
  }[];
  const existentes = new Set(opcoes.map((opcao) => opcao.valor));
  for (const valor of [...historicas, selecionada]) {
    if (!valor.trim() || existentes.has(valor)) continue;
    opcoes.push({ valor, rotulo: valor });
    existentes.add(valor);
  }
  return opcoes;
}
