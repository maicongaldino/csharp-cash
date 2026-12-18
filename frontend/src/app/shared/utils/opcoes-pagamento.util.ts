interface CartaoPagamento {
  id: string;
  nome: string;
  arquivado?: boolean;
}

interface OpcaoPagamento {
  valor: string;
  rotulo: string;
  desabilitada?: boolean;
}

/** Exibe o vínculo histórico atual, mas impede selecioná-lo como novo pagamento. */
export function obterOpcoesPagamento(
  cartoes: readonly CartaoPagamento[],
  selecionado: string,
): OpcaoPagamento[] {
  const opcoes: OpcaoPagamento[] = [
    { valor: 'DINHEIRO', rotulo: 'Dinheiro' },
    { valor: 'PIX', rotulo: 'Pix' },
    ...cartoes
      .filter((cartao) => !cartao.arquivado)
      .map((cartao) => ({ valor: cartao.id, rotulo: cartao.nome })),
  ];
  if (selecionado && !opcoes.some((opcao) => opcao.valor === selecionado)) {
    const arquivado = cartoes.find((cartao) => cartao.id === selecionado);
    opcoes.push({
      valor: selecionado,
      rotulo: arquivado ? arquivado.nome + ' (arquivado)' : 'Pagamento não disponível',
      desabilitada: true,
    });
  }
  return opcoes;
}
