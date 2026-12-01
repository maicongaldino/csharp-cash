import '@angular/compiler';
import { ServicoDexie } from '../src/app/core/services/servico-dexie.service';
import type { Transacao } from '../src/app/shared/models/transacao.model';

function exigir(condicao: boolean, mensagem: string): void {
  if (!condicao) throw new Error(mensagem);
}

async function executar(): Promise<void> {
  const servico = new ServicoDexie();
  const transacao: Transacao = { id: 'teste-1', descricao: 'Fictícia', valor: 42, data: '2026-01-01', tipo: 'despesa', categoria: 'Casa', metodoPagamento: 'PIX' };
  const config = { rendaMensal: 1000, metaEconomiaPorcentagem: 10, dinheiroGuardadoAtual: 50, objetivoFinanceiro: 500 };
  await servico.salvarEstado({ transacoes: [transacao], fixos: [], cartoes: [], config });
  const outro = new ServicoDexie();
  exigir((await outro.obterEstado()).transacoes[0]?.valor === 42, 'Leitura em nova instância');
  const json = await outro.exportarDadosComoJson();
  await outro.salvarEstado({ transacoes: [], fixos: [], cartoes: [], config });
  await outro.importarDadosDoJson(json);
  exigir((await outro.obterEstado()).transacoes[0]?.id === transacao.id, 'Restauração JSON');
  let rejeitou = false;
  try {
    await outro.salvarEstado({ transacoes: [transacao, transacao], fixos: [], cartoes: [], config });
  } catch {
    rejeitou = true;
  }
  exigir(rejeitou, 'Duplicidade deveria falhar');
  exigir((await outro.obterEstado()).transacoes.length === 1, 'Rollback deveria preservar dados');
}

executar().then(() => {
  document.body.textContent = 'SMOKE_OK';
}).catch((erro: unknown) => {
  document.body.textContent = 'SMOKE_ERRO: ' + String(erro);
});
