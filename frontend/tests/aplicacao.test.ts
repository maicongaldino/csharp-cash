import '@angular/compiler';
import { FormBuilder } from '@angular/forms';
import {
  dataCivilValida,
  competenciaValida,
  valorMonetarioValido,
} from '../src/app/shared/utils/validacao-financeira.util.js';
import { criarFormularioNovoGasto } from '../src/app/features/dashboard/forms/novo-gasto.form.js';
import { criarFormularioTransacao } from '../src/app/features/transacoes/forms/transacoes.form.js';
import { criarFormularioFixos } from '../src/app/features/fixos/forms/fixos.form.js';
import { criarFormularioCartao } from '../src/app/features/carteira/forms/carteira.form.js';
import { obterOpcoesPagamento } from '../src/app/shared/utils/opcoes-pagamento.util.js';
import {
  obterOpcoesCategoria,
  getIconeCategoria,
} from '../src/app/shared/utils/formatacao.util.js';
import { criarProtecaoSaida } from '../src/app/core/utils/protecao-saida.util.js';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { obterDataLocalISO, obterAnoMesLocal } from '../src/app/shared/utils/data.util.js';
import { AnaliseFinanceiraService } from '../src/app/core/services/analise-financeira.service.js';
import {
  paraCentavos,
  paraReais,
  somarValores,
  normalizarValor,
  LIMITE_CENTAVOS,
  calcularPercentualMonetario,
} from '../src/app/shared/utils/monetario.util.js';
import { prepararAlteracaoConfiguracao } from '../src/app/core/services/preparar-alteracao-configuracao.js';
import { gerarCsvTransacoes } from '../src/app/features/transacoes/utils/exportacao-csv.util.js';
import type { Transacao } from '../src/app/shared/models/transacao.model.js';

const transacao = (
  id: string,
  valor: number,
  data: string,
  categoria = 'Casa',
  tipo: Transacao['tipo'] = 'despesa',
): Transacao => ({
  id,
  valor,
  data,
  categoria,
  tipo,
  descricao: 'Teste',
  metodoPagamento: 'PIX',
});

test('obterDataLocalISO_QuandoAnoBissexto_DeveFormatarDataLocal', () => {
  assert.equal(obterDataLocalISO(new Date(2024, 1, 29, 23, 59)), '2024-02-29');
});
test('obterAnoMesLocal_QuandoJaneiro_DevePreencherZero', () => {
  assert.equal(obterAnoMesLocal(new Date(2026, 0, 1)), '2026-01');
});
test('obterDataLocalISO_QuandoViradaDeAno_DevePreservarDia', () => {
  assert.equal(obterDataLocalISO(new Date(2025, 11, 31)), '2025-12-31');
  assert.equal(obterDataLocalISO(new Date(2026, 0, 1)), '2026-01-01');
});
test('montarGraficoBarras_QuandoSemTransacoes_DeveRetornarVazio', () => {
  assert.deepEqual(new AnaliseFinanceiraService().montarGraficoBarras([], false, '2024-02'), []);
});
test('montarGraficoBarras_QuandoFevereiroBissexto_DeveAgruparDespesas', () => {
  const dados = [
    transacao('1', 10, '2024-02-03'),
    transacao('2', 15, '2024-02-03'),
    transacao('3', 100, '2024-02-03', 'Casa', 'receita'),
  ];
  const resultado = new AnaliseFinanceiraService().montarGraficoBarras(dados, false, '2024-02');
  assert.equal(resultado.length, 29);
  assert.deepEqual(resultado[2], { label: '03/02', valor: 25, altura: 100 });
  assert.equal(resultado[0]?.valor, 0);
});
test('montarGraficoBarras_QuandoTodoPeriodo_DeveOrdenarMeses', () => {
  const dados = [transacao('1', 20, '2024-03-01'), transacao('2', 10, '2024-01-01')];
  assert.deepEqual(
    new AnaliseFinanceiraService().montarGraficoBarras(dados, true, '').map((x) => x.valor),
    [10, 20],
  );
});
test('gastosPorCategoria_QuandoCategoriasRepetidas_DeveSomarOrdenarELimitar', () => {
  const dados = [
    transacao('1', 10, '2024-01-01'),
    transacao('2', 15, '2024-01-02'),
    transacao('3', 20, '2024-01-02', 'Lazer'),
  ];
  assert.deepEqual(new AnaliseFinanceiraService().gastosPorCategoria(dados, 1), [
    { label: 'Casa', valor: 25 },
  ]);
});
test('gastosPorCategoria_QuandoVazio_DeveRetornarVazio', () => {
  assert.deepEqual(new AnaliseFinanceiraService().gastosPorCategoria([]), []);
});

test('paraCentavos_QuandoMeioCentavo_DeveArredondarDecimalmente', () => {
  assert.equal(paraCentavos(1.005), 101);
  assert.equal(paraCentavos(2.675), 268);
  assert.equal(paraCentavos(0.1 + 0.2), 30);
  assert.equal(paraCentavos(1e-7), 0);
  assert.equal(normalizarValor(42.999), 43);
});
test('paraCentavos_QuandoValorInvalido_DeveRejeitar', () => {
  for (const valor of [-1, NaN, Infinity, 1e100]) assert.throws(() => paraCentavos(valor));
  for (const centavos of [0, 1, 101, 1234567890123])
    assert.equal(paraCentavos(paraReais(centavos)), centavos);
});
test('somarValores_QuandoDecimais_DeveSomarEmCentavos', () => {
  assert.equal(somarValores([0.1, 0.2]), 0.3);
  assert.equal(paraCentavos(paraReais(LIMITE_CENTAVOS)), LIMITE_CENTAVOS);
  assert.throws(() => paraReais(LIMITE_CENTAVOS + 1));
  assert.equal(somarValores([0.1, 0.2, -0.5]), -0.2);
  assert.throws(() => somarValores([Number.MAX_SAFE_INTEGER / 100, Number.MAX_SAFE_INTEGER / 100]));
});
test('saldoAcumuladoMensal_QuandoVariosDias_DeveAcumularPorDataCompleta', () => {
  const dados = [
    transacao('1', 0.1, '2024-01-03'),
    transacao('2', 0.2, '2024-02-03'),
    transacao('3', 0.5, '2024-02-04', 'Casa', 'receita'),
  ];
  assert.deepEqual(new AnaliseFinanceiraService().saldoAcumuladoMensal(dados), [
    { label: '03/01', valor: -0.1 },
    { label: '03/02', valor: -0.3 },
    { label: '04/02', valor: 0.2 },
  ]);
});
test('gastosPorCategoria_QuandoReceita_DeveConsiderarSomenteDespesas', () => {
  const dados = [
    transacao('1', 0.1, '2024-01-01'),
    transacao('2', 0.2, '2024-01-02'),
    transacao('3', 50, '2024-01-02', 'Casa', 'receita'),
  ];
  assert.deepEqual(new AnaliseFinanceiraService().gastosPorCategoria(dados), [
    { label: 'Casa', valor: 0.3 },
  ]);
});

test('calcularPercentualMonetario_QuandoMeioCentavo_DeveArredondarSemErroBinario', () => {
  assert.equal(calcularPercentualMonetario(0.35, 90), 0.32);
  assert.equal(calcularPercentualMonetario(0.82, 75), 0.62);
  assert.equal(calcularPercentualMonetario(0.2, 2.5), 0.01);
  assert.equal(calcularPercentualMonetario(2.05, 90), 1.85);
  assert.equal(calcularPercentualMonetario(100, 0), 0);
  assert.equal(calcularPercentualMonetario(123.45, 100), 123.45);
  assert.throws(() => calcularPercentualMonetario(100, 101));
  assert.throws(() => calcularPercentualMonetario(100, -1));
  assert.throws(() => calcularPercentualMonetario(100, NaN));
});

const configuracaoBase = {
  rendaMensal: 1000,
  metaEconomiaPorcentagem: 10,
  dinheiroGuardadoAtual: 0,
  objetivoFinanceiro: 5000,
  nomeObjetivoFinanceiro: '',
};

test('prepararAlteracaoConfiguracao_QuandoSemMudanca_DeveDispensarGravacao', () => {
  assert.equal(prepararAlteracaoConfiguracao(configuracaoBase, {}), null);
  assert.equal(prepararAlteracaoConfiguracao(configuracaoBase, { rendaMensal: 1000.001 }), null);
  assert.equal(prepararAlteracaoConfiguracao(configuracaoBase, { ...configuracaoBase }), null);
});
test('prepararAlteracaoConfiguracao_QuandoAlterada_DeveNormalizarEPreservarCampos', () => {
  assert.deepEqual(prepararAlteracaoConfiguracao(configuracaoBase, { rendaMensal: 1234.565 }), {
    ...configuracaoBase,
    rendaMensal: 1234.57,
  });
  assert.equal(configuracaoBase.rendaMensal, 1000);
});
test('prepararAlteracaoConfiguracao_QuandoInvalida_DeveRejeitar', () => {
  assert.throws(() => prepararAlteracaoConfiguracao(configuracaoBase, { rendaMensal: -1 }));
  assert.throws(() =>
    prepararAlteracaoConfiguracao(configuracaoBase, { metaEconomiaPorcentagem: NaN }),
  );
  assert.throws(() =>
    prepararAlteracaoConfiguracao(configuracaoBase, { metaEconomiaPorcentagem: 101 }),
  );
});
test('prepararAlteracaoConfiguracao_QuandoEventosRepetidos_DeveReduzirGravacoes', () => {
  let atual = configuracaoBase;
  let gravacoes = 0;
  for (const metaEconomiaPorcentagem of [10, 10, 20, 20, 20, 30, 30]) {
    const alteracao = prepararAlteracaoConfiguracao(atual, { metaEconomiaPorcentagem });
    if (alteracao) {
      atual = alteracao;
      gravacoes++;
    }
  }
  assert.equal(gravacoes, 2);
  assert.equal(atual.metaEconomiaPorcentagem, 30);
});

test('montarGraficoBarras_QuandoValoresInferioresAUmReal_DevePreservarEscalaMinima', () => {
  const dados = [transacao('1', 0.25, '2024-02-01'), transacao('2', 0.5, '2024-02-02')];
  const analytics = new AnaliseFinanceiraService();
  const diario = analytics.montarGraficoBarras(dados, false, '2024-02');
  assert.equal(diario[0]?.altura, 25);
  assert.equal(diario[1]?.altura, 50);
  assert.equal(analytics.montarGraficoBarras(dados, true, '')[0]?.altura, 75);
});

test('gerarCsvTransacoes_QuandoVazio_DeveRetornarCabecalho', () => {
  assert.equal(
    gerarCsvTransacoes([]),
    'id,descricao,valor,data,tipo,categoria,metodoPagamento,origemFixoId,competenciaFixo',
  );
});

test('gerarCsvTransacoes_QuandoTextoComAspasVirgulaEQuebra_DeveEscaparCampos', () => {
  const registro = { ...transacao('1', 12.3, '2026-12-01'), descricao: 'Mercado, "extra"\nCasa' };
  assert.equal(
    gerarCsvTransacoes([registro]).split('\r\n')[1],
    '"1","Mercado, ""extra""\nCasa",12.30,"2026-12-01","despesa","Casa","PIX","",""',
  );
});

test('gerarCsvTransacoes_QuandoFormula_DeveNeutralizarSemModificarRegistro', () => {
  for (const descricao of [
    '=1+1',
    '+1',
    '-1',
    '@SUM(1)',
    '  =1',
    '\ttexto',
    '\rtexto',
    '\ntexto',
    '＝1',
  ]) {
    const registro = { ...transacao('1', 10, '2026-12-01'), descricao };
    const csv = gerarCsvTransacoes([registro]);
    assert.ok(csv.includes('"' + "'" + descricao + '"'), descricao);
    assert.equal(registro.descricao, descricao);
  }
});

test('NovoGasto_QuandoBancoNovo_DeveAceitarTodasAsCategoriasDoCatalogo', () => {
  const form = criarFormularioNovoGasto(new FormBuilder());
  form.patchValue({ descricao: 'Mercado', valor: 12.3 });
  for (const opcao of obterOpcoesCategoria()) {
    form.controls.categoria.setValue(opcao.valor);
    assert.equal(form.pending, false);
    assert.equal(form.valid, true, opcao.valor);
  }
  assert.equal(form.controls.data.value, obterDataLocalISO());
});

test('Categorias_QuandoHistoricas_DevePreservarIdsEDeduplicarOpcoes', () => {
  const opcoes = obterOpcoesCategoria(
    ['Casa', 'Categoria antiga', 'Categoria antiga', '  '],
    'Outra',
  );
  assert.equal(opcoes.filter((opcao) => opcao.valor === 'Casa').length, 1);
  assert.equal(opcoes.filter((opcao) => opcao.valor === 'Categoria antiga').length, 1);
  assert.ok(opcoes.some((opcao) => opcao.valor === 'Outra'));
  assert.equal(opcoes.find((opcao) => opcao.valor === 'Alimentacao')?.rotulo, 'Alimentação');
  assert.equal(getIconeCategoria('Alimentacao'), '🍔');
  assert.equal(getIconeCategoria('Categoria antiga'), '📦');
});

test('Formularios_QuandoTextoVazioOuCurtoAposTrim_DeveRejeitar', () => {
  const fb = new FormBuilder();
  const controles = [
    criarFormularioNovoGasto(fb).controls.descricao,
    criarFormularioTransacao(fb).controls.descricao,
    criarFormularioFixos(fb).controls.descricao,
    criarFormularioCartao(fb).controls.nome,
  ];
  for (const controle of controles) {
    controle.setValue('   ');
    assert.ok(controle.hasError('required'));
    controle.setValue(' A ');
    assert.ok(controle.hasError('minlength'));
    controle.setValue(' Ab ');
    assert.equal(controle.valid, true);
  }
});

test('ValidacaoFinanceira_QuandoDatasInvalidas_DeveRejeitarSemConverterFuso', () => {
  assert.equal(dataCivilValida('2024-02-29'), true);
  for (const valor of [
    '2025-02-29',
    '2026-04-31',
    '2026-00-01',
    '2026-01-00',
    '2026-1-01',
    'data',
  ]) {
    assert.equal(dataCivilValida(valor), false, valor);
  }
  assert.equal(competenciaValida('2026-12'), true);
  assert.equal(competenciaValida('2026-13'), false);
});

test('Formularios_QuandoValoresInvalidos_DeveBloquearAntesDaPersistencia', () => {
  const fb = new FormBuilder();
  const gasto = criarFormularioNovoGasto(fb);
  for (const valor of [NaN, Infinity, -1, 0, 0.001, Number.MAX_SAFE_INTEGER]) {
    gasto.controls.valor.setValue(valor);
    assert.ok(gasto.controls.valor.invalid, String(valor));
  }
  gasto.controls.valor.setValue(0.01);
  assert.ok(gasto.controls.valor.valid);
  gasto.controls.data.setValue('2026-02-30');
  assert.ok(gasto.controls.data.hasError('dataCivil'));
  gasto.controls.descricao.setValue('x'.repeat(501));
  assert.ok(gasto.controls.descricao.hasError('maxlength'));
  const fixos = criarFormularioFixos(fb);
  fixos.controls.diaVencimento.setValue(2.5);
  assert.ok(fixos.controls.diaVencimento.hasError('diaVencimento'));
  fixos.controls.vigenteAte.setValue('2026-13');
  assert.ok(fixos.controls.vigenteAte.hasError('competencia'));
  assert.equal(valorMonetarioValido(0), true);
});

test('Pagamento_QuandoCartaoArquivado_DeveExcluirDeNovasOpcoesEPreservarVinculoAtual', () => {
  const cartoes = [
    { id: 'ativo', nome: 'Cartão ativo', arquivado: false },
    { id: 'antigo', nome: 'Cartão antigo', arquivado: true },
  ];
  assert.equal(
    obterOpcoesPagamento(cartoes, 'PIX').some((opcao) => opcao.valor === 'antigo'),
    false,
  );
  const atual = obterOpcoesPagamento(cartoes, 'antigo').find((opcao) => opcao.valor === 'antigo');
  assert.deepEqual(atual, {
    valor: 'antigo',
    rotulo: 'Cartão antigo (arquivado)',
    desabilitada: true,
  });
  assert.equal(
    obterOpcoesPagamento(cartoes, 'ativo').find((opcao) => opcao.valor === 'ativo')?.desabilitada,
    undefined,
  );
  assert.equal(
    obterOpcoesPagamento(cartoes, 'legado').find((opcao) => opcao.valor === 'legado')?.desabilitada,
    true,
  );
});

test('Csv_QuandoPagamentoRecorrente_DeveExportarDataECompetenciaSeparadas', () => {
  const registro = {
    ...transacao('1', 100, '2026-03-05'),
    origemFixoId: 'f',
    competenciaFixo: '2026-02',
  };
  assert.ok(
    gerarCsvTransacoes([registro]).includes('"2026-03-05","despesa","Casa","PIX","f","2026-02"'),
  );
});

test('ProtecaoSaida_QuandoHaRascunho_DevePedirConfirmacaoAteLiberar', () => {
  const alvo = new EventTarget();
  const protecao = criarProtecaoSaida(alvo);
  const disparar = () => alvo.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  assert.equal(disparar(), true);
  protecao.atualizar(true);
  protecao.atualizar(true);
  assert.equal(disparar(), false);
  protecao.atualizar(false);
  assert.equal(disparar(), true);
  protecao.atualizar(true);
  protecao.destruir();
  assert.equal(disparar(), true);
});

test('prepararAlteracaoConfiguracao_QuandoNomeAlterado_DeveNormalizarEPreservarValores', () => {
  assert.deepEqual(
    prepararAlteracaoConfiguracao(configuracaoBase, { nomeObjetivoFinanceiro: ' Minha R3 ' }),
    { ...configuracaoBase, nomeObjetivoFinanceiro: 'Minha R3' },
  );
  assert.equal(
    prepararAlteracaoConfiguracao(configuracaoBase, { nomeObjetivoFinanceiro: ' ' }),
    null,
  );
  assert.throws(() =>
    prepararAlteracaoConfiguracao(configuracaoBase, { nomeObjetivoFinanceiro: 'a'.repeat(81) }),
  );
  assert.throws(() =>
    prepararAlteracaoConfiguracao(configuracaoBase, { nomeObjetivoFinanceiro: 'a\tb' }),
  );
});

test('paraCentavos_QuandoValorNormalizado_DevePreservarCadaCentavo', () => {
  for (let centavos = 0; centavos <= 100000; centavos++) {
    assert.equal(paraCentavos(centavos / 100), centavos);
  }
  assert.equal(paraCentavos(-0), 0);
  assert.equal(paraCentavos(1_000_000_000), 100_000_000_000);
  assert.equal(paraCentavos(1_000_000_000.01), 100_000_000_001);
  assert.equal(paraCentavos(1_000_000_000.005), 100_000_000_001);
});
