import assert from 'node:assert/strict';

/** Gera um estado financeiro fictício no formato dos contratos da API v1. */
export function criarDadosDemonstracao(totalBenchmark = null, comHistorico = false) {
  if (comHistorico && totalBenchmark !== null) {
    throw new Error('A demonstração histórica não é um benchmark.');
  }
  if (totalBenchmark !== null && ![1000, 10000, 50000, 100000].includes(totalBenchmark)) {
    throw new Error('Volume inválido para o benchmark fictício.');
  }

  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const data = (dia) =>
    `${agora.getFullYear()}-${mes}-${String(Math.min(dia, agora.getDate())).padStart(2, '0')}`;

  const planejamento = {
    id: 'demo-plano-1',
    versao: 1,
    rendaCentavos: 620000,
    percentual: 20,
    guardadoCentavos: 350000,
    objetivoCentavos: 1500000,
    nomeObjetivo: comHistorico ? 'Minha próxima conquista: realizar o sonho de uma Yamaha R3' : '',
  };

  const cartoes = [
    {
      id: 'demo-cartao-1',
      versao: 1,
      nome: 'Cartão exemplo',
      arquivado: false,
      limiteCentavos: 450000,
    },
    {
      id: 'demo-cartao-2',
      versao: 1,
      nome: 'Cartão viagens',
      arquivado: false,
      limiteCentavos: 250000,
    },
  ];

  const condicoes = [
    {
      id: 'demo-fixo-1',
      versao: 1,
      descricao: 'Moradia exemplo',
      categoria: 'Casa',
      dia: 5,
      centavos: 145000,
      inicio: '2020-01-01',
      fim: null,
    },
    {
      id: 'demo-fixo-2',
      versao: 1,
      descricao: 'Internet exemplo',
      categoria: 'Casa',
      dia: 15,
      centavos: 10990,
      inicio: '2020-01-01',
      fim: null,
    },
  ];

  const transacoes = [];
  if (totalBenchmark !== null) {
    const baseData = Date.UTC(2024, 0, 1);
    for (let i = 1; i <= totalBenchmark; i++) {
      const d = new Date(baseData + (i % 800) * 86_400_000);
      const iso = d.toISOString().slice(0, 10);
      transacoes.push({
        id: 'bench-' + i,
        versao: 1,
        tipo: 'despesa',
        descricao: 'Registro fictício ' + i,
        categoria: 'Casa',
        centavos: 1234,
        data: iso,
        meio: 'pix',
        cartao: null,
        fixo: null,
        competencia: null,
      });
    }
  } else {
    for (const [id, descricao, valor, dia, categoria] of [
      ['1', 'Mercado exemplo', 28570, 2, 'Alimentação'],
      ['2', 'Transporte exemplo', 8500, 4, 'Transporte'],
      ['3', 'Cinema exemplo', 6200, 8, 'Lazer'],
      ['4', 'Farmácia exemplo', 4890, 10, 'Saúde'],
    ]) {
      transacoes.push({
        id: 'demo-transacao-' + id,
        versao: 1,
        tipo: 'despesa',
        descricao,
        categoria,
        centavos: valor,
        data: data(dia),
        meio: id === '2' ? 'cartao' : 'pix',
        cartao: id === '2' ? 'demo-cartao-2' : null,
        fixo: null,
        competencia: null,
      });
    }
    transacoes.push({
      id: 'demo-transacao-5',
      versao: 1,
      tipo: 'receita',
      descricao: 'Renda extra exemplo',
      categoria: 'Outros',
      centavos: 35000,
      data: data(1),
      meio: 'pix',
      cartao: null,
      fixo: null,
      competencia: null,
    });

    if (comHistorico) {
      const despesas = [
        [2, 'Moradia', 145000, 'Casa'],
        [4, 'Mercado', 28400, 'Alimentação'],
        [6, 'Combustível', 13500, 'Transporte'],
        [8, 'Restaurante', 9800, 'Alimentação'],
        [10, 'Farmácia', 6200, 'Saúde'],
        [12, 'Mercado', 21800, 'Alimentação'],
        [14, 'Cinema', 7500, 'Lazer'],
        [15, 'Internet', 10990, 'Casa'],
        [18, 'Combustível', 12000, 'Transporte'],
        [21, 'Mercado', 24600, 'Alimentação'],
        [24, 'Passeio', 16500, 'Lazer'],
        [27, 'Compras', 12600, 'Outros'],
      ];
      for (let atraso = 5; atraso >= 0; atraso--) {
        const referencia = new Date(agora.getFullYear(), agora.getMonth() - atraso, 1);
        const competencia =
          referencia.getFullYear() + '-' + String(referencia.getMonth() + 1).padStart(2, '0');
        const dataHistorica = (dia) =>
          competencia +
          '-' +
          String(atraso === 0 ? Math.min(dia, agora.getDate()) : dia).padStart(2, '0');
        transacoes.push({
          id: 'demo-historico-renda-' + atraso,
          versao: 1,
          tipo: 'receita',
          descricao: 'Receita mensal fictícia',
          categoria: 'Outros',
          centavos: 620000 - atraso * 12000,
          data: dataHistorica(1),
          meio: 'pix',
          cartao: null,
          fixo: null,
          competencia: null,
        });
        for (const [indice, [dia, descricao, valor, categoria]] of despesas.entries()) {
          transacoes.push({
            id: 'demo-historico-' + atraso + '-' + indice,
            versao: 1,
            tipo: 'despesa',
            descricao: descricao + ' fictício',
            categoria,
            centavos: valor + ((atraso + indice) % 5) * 1500,
            data: dataHistorica(dia),
            meio: 'pix',
            cartao: null,
            fixo: null,
            competencia: null,
          });
        }
      }
    }
  }

  assert.equal(transacoes.length, totalBenchmark ?? (comHistorico ? 83 : 5));
  return { planejamento, cartoes, condicoes, transacoes };
}
