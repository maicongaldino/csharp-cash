export interface DestinoBusca {
  rota: string;
  titulo: string;
  descricao: string;
  termos: string;
}

const DESTINOS_BUSCA: readonly DestinoBusca[] = [
  {
    rota: 'dashboard',
    titulo: 'Visão geral',
    descricao: 'Resumo financeiro e gráficos',
    termos: 'dashboard início saldo',
  },
  {
    rota: 'transacoes',
    titulo: 'Transações',
    descricao: 'Consultar e registrar movimentações',
    termos: 'despesa gasto receita lançamento compra',
  },
  {
    rota: 'fixos',
    titulo: 'Gastos fixos',
    descricao: 'Contas recorrentes e pagamentos',
    termos: 'conta vencimento mensalidade boleto',
  },
  {
    rota: 'carteira',
    titulo: 'Carteira',
    descricao: 'Consultar cartões cadastrados',
    termos: 'cartão crédito limite',
  },
  {
    rota: 'planejamento',
    titulo: 'Planejamento',
    descricao: 'Renda, economia e objetivos',
    termos: 'meta guardar dinheiro orçamento',
  },
  {
    rota: 'configuracoes',
    titulo: 'Configurações',
    descricao: 'Conta, aparência e notificações',
    termos: 'conta sessao tema aparencia notificacoes pwa ajustes',
  },
];

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function buscarDestinos(consulta: string): readonly DestinoBusca[] {
  const palavras = normalizar(consulta).split(/\s+/).filter(Boolean);
  return DESTINOS_BUSCA.filter((destino) => {
    const indice = normalizar(destino.titulo + ' ' + destino.descricao + ' ' + destino.termos);
    return palavras.every((palavra) => indice.includes(palavra));
  });
}
