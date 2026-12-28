import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  verificarCsp,
  avaliar,
  clicarFundoDialogo,
  esperar,
  recarregar,
  verificarCache,
  selecionarAnalise,
} from './cdp.mjs';

const verificarCabecalho = `(() => {
  const marca = document.querySelector('.cash-marca-link').getBoundingClientRect();
  const nav = document.querySelector('.cash-nav');
  const destinos = nav.getBoundingClientRect();
  const acoes = document.querySelector('.cash-header-acoes').getBoundingClientRect();
  const superior = innerWidth >= 768;
  const cabecalho = document.querySelector('.cash-header').getBoundingClientRect();
  const largura = document.documentElement.clientWidth;
  return marca.left >= 0 && marca.right <= acoes.left && acoes.right <= largura &&
    Math.abs((marca.top + marca.bottom) - (acoes.top + acoes.bottom)) <= 2 &&
    (superior
      ? getComputedStyle(nav).position === 'relative' &&
        destinos.top >= cabecalho.top && destinos.bottom <= cabecalho.bottom + 1 &&
        marca.right <= destinos.left && destinos.right <= acoes.left &&
        Math.abs((destinos.left + destinos.right) - largura) <= 2
      : getComputedStyle(nav).position === 'fixed' && Math.abs(destinos.bottom - innerHeight) <= 1) &&
    document.documentElement.scrollWidth <= largura + 1;
})()`;

/** Jornadas de persistência remota, acessibilidade, responsividade, PWA e atualização segura. */
export async function executarJornadas({
  primeiro,
  base,
  pasta,
  estadoServidor,
  versaoEsperada,
  buildEsperado,
}) {
  const pronto = "!!document.querySelector('#editar-planejamento')";
  const meta =
    "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '37% da renda'";
  const navegar = (rotulo) =>
    avaliar(
      primeiro,
      `Array.from(document.querySelectorAll('nav a')).find(a => (a.getAttribute('aria-label') ?? a.getAttribute('title')) === ${JSON.stringify(rotulo)}).click()`,
    );

  await esperar(primeiro, pronto, 'Planejamento não abriu');
  await verificarCsp(primeiro);

  const fecharMetas = "document.querySelector('#edicao-planejamento .cash-dialogo-fechar').click()";
  const abrirMetas = "document.querySelector('#editar-planejamento[aria-expanded=false]')?.click()";
  await esperar(
    primeiro,
    "!!document.querySelector('#editar-planejamento[aria-expanded=false][aria-haspopup=dialog]') && !document.querySelector('#edicao-planejamento dialog')?.open",
    'Edição de metas deveria iniciar recolhida',
  );
  await avaliar(primeiro, abrirMetas);
  await esperar(
    primeiro,
    "!!document.querySelector('#editar-planejamento[aria-expanded=true]') && document.querySelector('#edicao-planejamento dialog')?.open",
    'Botão não abriu a edição de metas',
  );
  const arvorePlanejamento = await primeiro('Accessibility.getFullAXTree');
  for (const rotulo of ['Renda mensal', 'Total já guardado', 'Objetivo financeiro']) {
    assert.ok(
      arvorePlanejamento.nodes.some(
        (no) => !no.ignored && no.role.value === 'textbox' && no.name?.value === rotulo,
      ),
      'Campo monetário sem nome acessível: ' + rotulo,
    );
  }
  await avaliar(primeiro, fecharMetas);

  const manifestoPwa = await avaliar(
    primeiro,
    "(async () => { const link = document.querySelector('link[rel=manifest]'); const resposta = await fetch(link.href); if (!resposta.ok) throw new Error('Manifesto indisponível'); const manifesto = await resposta.json(); return { nome: manifesto.short_name, idioma: manifesto.lang, modo: manifesto.display, inicio: new URL(manifesto.start_url, link.href).pathname, escopo: new URL(manifesto.scope, link.href).pathname, icones: await Promise.all(manifesto.icons.map(async i => { const r = await fetch(new URL(i.src, link.href)); return { status: r.status, tipo: r.headers.get('content-type'), tamanho: (await r.arrayBuffer()).byteLength }; })) }; })()",
  );
  assert.equal(manifestoPwa.nome, 'C#ASH');
  assert.equal(manifestoPwa.idioma, 'pt-BR');
  assert.equal(manifestoPwa.modo, 'standalone');
  assert.equal(manifestoPwa.inicio, base);
  assert.equal(manifestoPwa.escopo, base);
  assert.ok(
    manifestoPwa.icones.length >= 2 &&
      manifestoPwa.icones.some((i) => i.tipo === 'image/png') &&
      manifestoPwa.icones.every(
        (i) =>
          i.status === 200 &&
          (i.tipo === 'image/png' || i.tipo === 'image/svg+xml') &&
          i.tamanho > 0,
      ),
    'Ícones PWA inválidos',
  );
  console.log('Manifesto PWA, escopo, URL inicial e ícones confirmados.');

  for (const largura of [320, 390, 768, 1024, 1280, 1440, 2560, 3440]) {
    await primeiro('Emulation.setDeviceMetricsOverride', {
      width: largura,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport não aplicado');
    const medidas = await avaliar(
      primeiro,
      "(() => ({ largura: document.documentElement.clientWidth, documento: document.documentElement.scrollWidth, links: [...document.querySelectorAll('nav a')].filter(a => a.checkVisibility()).map(a => ({ altura: a.getBoundingClientRect().height, esquerda: a.getBoundingClientRect().left, direita: a.getBoundingClientRect().right })), ativo: document.querySelector('nav a[aria-current=page]')?.getAttribute('aria-label') ?? document.querySelector('nav a[aria-current=page]')?.getAttribute('title') }))()",
    );
    assert.ok(
      await avaliar(primeiro, verificarCabecalho),
      'Zonas do cabeçalho se sobrepõem: ' + largura,
    );
    assert.equal(medidas.links.length, largura < 768 ? 5 : 6);
    assert.equal(medidas.ativo, 'Planejamento');
    assert.ok(
      medidas.links.every(
        (link) => link.altura >= 44 && link.esquerda >= 0 && link.direita <= medidas.largura + 1,
      ),
      'Navegação fora do viewport: ' + largura,
    );
    console.log(
      'Navegação responsiva validada em ' +
        largura +
        ' px; largura do documento: ' +
        medidas.documento,
    );
  }

  await primeiro('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  assert.ok(await avaliar(primeiro, verificarCabecalho), 'Menu superior indisponível');
  assert.equal(
    await avaliar(primeiro, "document.querySelector('.cash-sidebar-controle') === null"),
    true,
  );
  await navegar('Configurações');
  await esperar(
    primeiro,
    `!!document.querySelector('a[href$="#aparencia"]')`,
    'Aparência indisponível',
  );
  await avaliar(primeiro, `document.querySelector('a[href$="#aparencia"]').click()`);
  await esperar(
    primeiro,
    "document.querySelector('#aparencia')?.checkVisibility() && !!document.querySelector('#tema-escuro') && !document.querySelector('[name=navegacao-desktop]')",
    'Preferência removida ainda aparece',
  );
  await avaliar(primeiro, "document.querySelector('#tema-claro').click()");
  await esperar(
    primeiro,
    "document.documentElement.dataset.tema === 'claro'",
    'Tema claro não aplicado pelas configurações',
  );
  await avaliar(primeiro, "document.querySelector('#tema-escuro').click()");
  await esperar(
    primeiro,
    "document.documentElement.dataset.tema === 'escuro'",
    'Tema escuro não aplicado pelas configurações',
  );
  for (const preferenciaAntiga of ['dock', 'invalido', 'superior']) {
    await avaliar(
      primeiro,
      `localStorage.setItem('csharp-cash-ui-navegacao-desktop', ${JSON.stringify(preferenciaAntiga)})`,
    );
    await recarregar(primeiro);
    await esperar(
      primeiro,
      verificarCabecalho,
      'Preferência antiga interferiu na navegação: ' + preferenciaAntiga,
    );
    assert.equal(
      await avaliar(
        primeiro,
        "document.querySelector('.cash-shell').hasAttribute('data-navegacao-desktop')",
      ),
      false,
    );
  }
  await primeiro('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await esperar(
    primeiro,
    "innerWidth === 390 && document.querySelectorAll('.cash-nav a').length === 6 && document.querySelector('.cash-nav').getBoundingClientRect().bottom === innerHeight",
    'Menu mobile mudou',
  );
  console.log(
    'Navegação única: preferências antigas ignoradas, temas preservados e menu inferior mobile intacto.',
  );

  await navegar('Planejamento');
  await esperar(primeiro, pronto, 'Planejamento não reabriu');
  await primeiro('Emulation.clearDeviceMetricsOverride');
  await avaliar(primeiro, abrirMetas);
  await avaliar(
    primeiro,
    "(() => { const campo = document.querySelector('#metaEconomiaPorcentagem'); for (const valor of ['35', '36', '37']) { campo.value = valor; campo.dispatchEvent(new Event('input', { bubbles: true })); campo.dispatchEvent(new Event('change', { bubbles: true })); } return true; })()",
  );
  await navegar('Carteira');
  await esperar(
    primeiro,
    "!!document.querySelector('app-carteira-page')",
    'Navegação não aguardou a gravação do planejamento',
  );
  await navegar('Planejamento');
  await esperar(primeiro, meta, 'Último valor não foi preservado ao sair do planejamento');
  assert.equal(
    await avaliar(
      primeiro,
      "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))",
    ),
    true,
    'Gravação concluída não deve bloquear recarga',
  );
  console.log('Gravação da configuração confirmada pela interface.');

  // O cenário hipotético não deve compartilhar o formulário persistido.
  const lerPlano = `JSON.stringify(['rendaMensal', 'objetivoFinanceiro', 'dinheiroGuardadoAtual', 'metaEconomiaPorcentagem', 'nomeObjetivoFinanceiro'].map(id => document.getElementById(id)?.value))`;
  await avaliar(primeiro, abrirMetas);
  const planoAntes = await avaliar(primeiro, lerPlano);
  await avaliar(primeiro, fecharMetas);
  await esperar(
    primeiro,
    "!document.querySelector('#edicao-planejamento dialog[open]')",
    'Modal não fechou antes de simular',
  );
  const abrirSimulador = "document.querySelector('#abrir-simulador')";
  const dialogoSimulador = "document.querySelector('#painel-simulador > dialog[open]')";
  const fecharSimulador = dialogoSimulador + ".querySelector('.cash-dialogo-fechar').click()";
  await avaliar(primeiro, abrirSimulador + '.focus(); ' + abrirSimulador + '.click()');
  await esperar(
    primeiro,
    '!!' +
      dialogoSimulador +
      "?.querySelector('#percentual-exato') && document.querySelector('#abrir-simulador').getAttribute('aria-expanded') === 'true'",
    'Simulador não abriu no diálogo',
  );
  await avaliar(
    primeiro,
    "document.querySelector('#personalizar-cenario').focus(); document.querySelector('#personalizar-cenario').click()",
  );
  await esperar(
    primeiro,
    "!!document.querySelector('app-simulador-objetivo #painel-visao-base #renda-simulada')",
    'Personalização do cenário não abriu',
  );
  await avaliar(
    primeiro,
    `(() => {
      for (const [id, valor] of [['renda-simulada', '500000'], ['alvo-simulado', '1000000'], ['saldo-simulado', '0']]) {
        const campo = document.querySelector('input#' + id);
        if (!campo) throw new Error('Campo de simulação ausente: ' + id);
        campo.value = valor;
        campo.dispatchEvent(new Event('input', { bubbles: true }));
      }
    })()`,
  );
  await avaliar(
    primeiro,
    "[...document.querySelectorAll('app-simulador-objetivo #painel-visao-base button')].find(b => b.textContent.trim() === 'Concluir personalização').click()",
  );
  await esperar(
    primeiro,
    "!document.querySelector('app-simulador-objetivo #painel-visao-base') && document.activeElement.id === 'personalizar-cenario'",
    'Personalização não restaurou o foco',
  );
  await avaliar(
    primeiro,
    "document.querySelector('#percentual-exato').value = '101'; document.querySelector('#percentual-exato').dispatchEvent(new Event('input', { bubbles: true }))",
  );
  await esperar(
    primeiro,
    "document.querySelector('#percentual-exato').getAttribute('aria-invalid') === 'true' && !document.querySelector('[data-simulador-prazo]')",
    'Percentual inválido não bloqueou a projeção',
  );
  await avaliar(
    primeiro,
    "document.querySelector('#percentual-exato').value = '20'; document.querySelector('#percentual-exato').dispatchEvent(new Event('input', { bubbles: true }))",
  );
  await esperar(
    primeiro,
    "document.querySelector('[data-simulador-prazo]')?.innerText.includes('10 meses') && Number(document.querySelector('#percentual-simulado').value) === 20",
    'Simulação de 20% não calculou dez meses',
  );
  await avaliar(primeiro, fecharSimulador);
  await esperar(
    primeiro,
    '!' +
      dialogoSimulador +
      ' && !document.querySelector("app-simulador-objetivo") && document.activeElement === ' +
      abrirSimulador,
    'Simulador não fechou restaurando o foco',
  );
  await avaliar(primeiro, abrirMetas);
  assert.equal(
    await avaliar(primeiro, lerPlano),
    planoAntes,
    'Simulação alterou o formulário real',
  );
  await avaliar(primeiro, fecharMetas);
  await recarregar(primeiro);
  await esperar(primeiro, meta, 'Simulação alterou a meta persistida após recarga');
  console.log('Simulador isolado da gravação, do progresso real e da recarga.');

  // Service Worker e cache da PWA (sem WASM nem /api/).
  await esperar(
    primeiro,
    '!!navigator.serviceWorker.controller',
    'Service Worker não assumiu controle',
  );
  await verificarCache(primeiro, process.env.CASH_PWA_ANTERIOR || pasta);

  // Transações: seletores, calendário, validações, falha de limite no servidor e rollback de rascunho.
  await navegar('Transações');
  await esperar(
    primeiro,
    'location.pathname === ' + JSON.stringify(base + 'transacoes'),
    'Menu não navegou para Transações',
  );
  await esperar(primeiro, "!!document.querySelector('#abrir-transacao')", 'Transações não abriu');
  await avaliar(
    primeiro,
    "(() => { if (!document.querySelector('#formulario-transacao')) document.querySelector('#abrir-transacao').click(); })()",
  );
  await esperar(
    primeiro,
    "!!document.querySelector('#formulario-transacao')",
    'Formulário de transação não abriu',
  );

  const seletorPagamento = 'app-pagamento-select .cash-seletor-gatilho';
  await avaliar(primeiro, `document.querySelector('${seletorPagamento}').click()`);
  await esperar(
    primeiro,
    "!!document.querySelector('app-pagamento-select dialog[open]')",
    'Seletor de pagamento não abriu',
  );
  await avaliar(
    primeiro,
    "document.querySelector('app-pagamento-select button[data-valor=PIX]').click()",
  );
  await esperar(
    primeiro,
    `document.querySelector('${seletorPagamento}').innerText.includes('Pix') && !document.querySelector('app-pagamento-select dialog[open]')`,
    'Seleção não foi aplicada',
  );
  await avaliar(primeiro, `document.querySelector('${seletorPagamento}').click()`);
  await avaliar(
    primeiro,
    "document.querySelector('app-pagamento-select dialog').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    primeiro,
    `!document.querySelector('app-pagamento-select dialog[open]') && document.activeElement === document.querySelector('${seletorPagamento}')`,
    'Escape não retornou foco ao seletor',
  );
  await avaliar(primeiro, `document.querySelector('${seletorPagamento}').click()`);
  await avaliar(
    primeiro,
    "document.querySelector('app-pagamento-select button[data-valor=DINHEIRO]').click()",
  );

  await avaliar(
    primeiro,
    "document.querySelector('app-transacoes-page form app-input-data button[aria-expanded]').click()",
  );
  await esperar(
    primeiro,
    "!!document.querySelector('app-transacoes-page form app-input-data .grid-cols-7')",
    'Calendário não abriu',
  );
  await esperar(
    primeiro,
    "document.activeElement?.matches('.cash-calendario-dias button[aria-pressed=true]')",
    'Calendário não focou a data selecionada',
  );
  await avaliar(
    primeiro,
    'document.querySelector(\'app-transacoes-page form app-input-data button[aria-label$=", selecionar ano"]\').click()',
  );
  await esperar(
    primeiro,
    "document.activeElement?.matches('.cash-calendario-opcoes button[aria-pressed=true]')",
    'Seleção de ano perdeu o foco',
  );
  await avaliar(primeiro, 'document.activeElement.click()');
  await esperar(
    primeiro,
    "document.activeElement?.matches('.cash-calendario-opcoes button[aria-pressed=true]') && document.activeElement.textContent.trim().length === 3",
    'Seleção de mês perdeu o foco',
  );
  await avaliar(
    primeiro,
    "document.querySelector('app-transacoes-page form app-input-data dialog').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    primeiro,
    "!document.querySelector('app-transacoes-page form app-input-data .grid-cols-7')",
    'Calendário não fechou com Escape',
  );

  const preencher = (valor, texto = 'Compra fictícia smoke') => `(() => {
    const form = document.querySelector('app-transacoes-page form');
    const descricao = form.querySelector('input[placeholder]');
    const moeda = form.querySelector('app-input-moeda input');
    descricao.value = ${JSON.stringify(texto)};
    descricao.dispatchEvent(new Event('input', { bubbles: true }));
    moeda.value = '${valor}';
    moeda.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`;
  const enviar = "document.querySelector('app-transacoes-page form button[type=submit]').click()";
  await avaliar(primeiro, enviar);
  await esperar(
    primeiro,
    "document.querySelector('app-transacoes-page form app-mensagem-erro')?.innerText.includes('Campo obrigatório')",
    'Validação obrigatória não exibida após envio vazio',
  );
  await avaliar(primeiro, preencher('999999999999999999'));
  await avaliar(primeiro, enviar);
  await esperar(
    primeiro,
    "document.querySelector('#formulario-transacao')?.innerText.includes('Informe um valor monetário válido dentro do limite permitido')",
    'Validação monetária não exibida no formulário',
  );
  await avaliar(primeiro, preencher('1234'));
  await avaliar(primeiro, enviar);
  await esperar(
    primeiro,
    "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke')",
    'Nova tentativa não gravou',
  );
  await esperar(
    primeiro,
    "!document.querySelector('#formulario-transacao')",
    'Modal não fechou após confirmação',
  );

  // Exercitar falha real no servidor (422 por estouro de limite global) preservando rascunho.
  await avaliar(primeiro, "document.querySelector('#abrir-transacao').click()");
  await esperar(
    primeiro,
    "document.querySelector('#descricao-transacao')?.value === ''",
    'Formulário não limpou após confirmação',
  );
  await avaliar(primeiro, preencher('4503599627370400', 'Compra excedente smoke'));
  await avaliar(primeiro, enviar);
  await esperar(
    primeiro,
    "document.body.innerText.includes('Não foi possível salvar. Tente novamente.')",
    'Falha real de persistência não comunicada',
  );
  await esperar(
    primeiro,
    "document.querySelector('#descricao-transacao')?.value === 'Compra excedente smoke'",
    'Rascunho perdido após rollback',
  );
  await avaliar(
    primeiro,
    "([...document.querySelector('#formulario-transacao').querySelectorAll('button')].find(b => b.textContent.trim() === 'Descartar')).click()",
  );
  await esperar(
    primeiro,
    "!!document.querySelector('app-dialogo-confirmacao dialog[open]')",
    'Confirmação de descarte não abriu após falha de gravação',
  );
  await avaliar(
    primeiro,
    "document.querySelector('app-dialogo-confirmacao dialog[open] app-botao button').click()",
  );
  await esperar(
    primeiro,
    "!document.querySelector('#formulario-transacao')",
    'Modal não fechou antes do reload',
  );
  await recarregar(primeiro);
  await esperar(
    primeiro,
    "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke') && document.querySelector('app-transacoes-page')?.innerText.includes('12,34')",
    'Transação perdida após reload',
  );

  // Menu de ações + confirmação de exclusão cancelada com Escape.
  await avaliar(
    primeiro,
    "document.querySelector('.cash-transacao-linha app-menu-acoes .cash-menu-gatilho').focus(); document.querySelector('.cash-transacao-linha app-menu-acoes .cash-menu-gatilho').click()",
  );
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-transacao-linha .cash-menu-acoes:popover-open [data-acao=excluir]')",
    'Menu da transação não abriu',
  );
  await avaliar(
    primeiro,
    "document.querySelector('.cash-transacao-linha .cash-menu-acoes:popover-open [data-acao=excluir]').click()",
  );
  const confirmacaoExclusao = 'app-dialogo-confirmacao dialog[open]';
  await esperar(
    primeiro,
    `document.activeElement === document.querySelector('${confirmacaoExclusao} [data-foco-inicial]')`,
    'A confirmação de exclusão precisa iniciar com foco em Cancelar',
  );
  await avaliar(
    primeiro,
    `document.querySelector('${confirmacaoExclusao}').dispatchEvent(new Event('cancel', { cancelable: true }))`,
  );
  await esperar(
    primeiro,
    `!document.querySelector('${confirmacaoExclusao}') && document.activeElement.matches('.cash-transacao-linha .cash-menu-gatilho') && document.body.innerText.includes('Compra fictícia smoke')`,
    'Cancelar a exclusão deve preservar a transação e devolver o foco',
  );
  console.log(
    'Validação monetária, falha remota, rascunho, rollback, reload e confirmação de exclusão aprovados.',
  );

  // Notificações em memória (sem gravar chaves financeiras em localStorage).
  await navegar('Planejamento');
  await esperar(primeiro, pronto, 'Planejamento não abriu');
  await avaliar(primeiro, abrirMetas);
  for (const [id, valor] of [
    ['objetivoFinanceiro', '10000'],
    ['dinheiroGuardadoAtual', '10000'],
  ]) {
    await avaliar(
      primeiro,
      `(() => { const campo = document.querySelector('app-planejamento-page input#${id}'); campo.value = '${valor}'; campo.dispatchEvent(new Event('input', { bubbles: true })); })()`,
    );
    await esperar(
      primeiro,
      "document.querySelector('.cash-gravacao')?.getAttribute('data-estado') === 'salvo'",
      'Planejamento não confirmou gravação',
    );
  }
  await avaliar(primeiro, fecharMetas);
  const abrirCentral = async () => {
    await avaliar(primeiro, "document.querySelector('.cash-notificacoes-abrir').click()");
    await esperar(primeiro, "document.querySelector('.cash-central').open", 'Central indisponível');
  };
  const fecharCentral = () =>
    avaliar(
      primeiro,
      "document.querySelector('.cash-central .cash-busca-cabecalho button').click()",
    );
  const conquista =
    "Array.from(document.querySelectorAll('.cash-central article')).find(a => a.textContent.includes('Você alcançou seu objetivo!'))";
  await abrirCentral();
  await esperar(
    primeiro,
    conquista + "?.textContent.includes('Nova')",
    'Conquista não apareceu na central',
  );
  assert.equal(
    await avaliar(
      primeiro,
      "localStorage.getItem('csharp-cash-notificacoes-v1') === null && localStorage.getItem('csharp-cash-notificacoes-v2') === null",
    ),
    true,
    'Metadados financeiros de notificações não devem ser persistidos em localStorage',
  );
  await avaliar(primeiro, conquista + ".querySelectorAll('button')[1].click()");
  await esperar(
    primeiro,
    conquista + "?.textContent.includes('Lida')",
    'Leitura não foi registrada na sessão',
  );
  await fecharCentral();
  console.log('Notificações em memória validadas sem gravação financeira em localStorage.');

  // Gráficos deferidos no Dashboard.
  await navegar('Dashboard');
  await esperar(primeiro, "!!document.querySelector('app-dashboard-page')", 'Dashboard não abriu');
  await avaliar(primeiro, "document.querySelector('[data-dashboard-modo=analise]').click()");
  await esperar(
    primeiro,
    "document.querySelector('[data-dashboard-modo=analise]').getAttribute('aria-pressed') === 'true' && !document.querySelector('.cash-dashboard-lista')",
    'Análise não substituiu a lista',
  );
  const graficos = [
    ['geral', 'evolucao', 'app-grafico-evolucao-financeira'],
    ['geral', 'saldo', 'app-grafico-saldo-acumulado-apex'],
    ['gastos', 'categorias', 'app-grafico-donut-apex'],
    ['gastos', 'frequencia', 'app-grafico-fluxo-diario-apex'],
    ['gastos', 'composicao', '.cash-analise-composicao'],
    ['tendencias', 'comparacao', 'app-analise-comparativa'],
    ['tendencias', 'intensidade', 'app-mapa-despesas'],
  ];
  for (const [grupo, pagina, seletor] of graficos) {
    await selecionarAnalise(primeiro, grupo, pagina);
    await esperar(
      primeiro,
      `(() => {
        const elemento = document.querySelector(${JSON.stringify(seletor)});
        if (!elemento) return false;
        const svg = elemento.querySelector('.apexcharts-svg');
        const resumo = elemento.querySelector('.cash-donut-unica');
        if (['evolucao', 'saldo', 'frequencia'].includes(${JSON.stringify(pagina)})) return !!svg;
        if (${JSON.stringify(pagina)} === 'categorias') return !!svg || !!resumo;
        return elemento.checkVisibility();
      })()`,
      'Análise não renderizou: ' + pagina,
    );
    assert.equal(
      await avaliar(primeiro, "document.querySelectorAll('[data-analise-ativa]').length"),
      1,
    );
    assert.equal(
      await avaliar(primeiro, "document.querySelectorAll('app-grafico-apex [role=alert]').length"),
      0,
    );
  }
  await avaliar(primeiro, "document.querySelector('[data-dashboard-modo=lista]').click()");
  console.log(`${graficos.length} páginas de análise verificadas com uma ativa por vez.`);

  // Busca global e central de notificações.
  await primeiro('Page.bringToFront');
  await avaliar(primeiro, "document.querySelector('.cash-marca-link').focus()");
  await avaliar(
    primeiro,
    "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }))",
  );
  await esperar(
    primeiro,
    "document.querySelector('#cash-busca').matches(':popover-open') && document.activeElement.id === 'cash-busca-campo'",
    'Busca global não abriu com foco',
  );
  await avaliar(
    primeiro,
    "(() => { const campo = document.querySelector('#cash-busca-campo'); campo.value = 'cartao'; campo.dispatchEvent(new Event('input', { bubbles: true })); })()",
  );
  await esperar(
    primeiro,
    "document.querySelectorAll('#cash-busca [data-destino]').length === 1 && document.querySelector('#cash-busca [data-destino]').textContent.includes('Carteira')",
    'Busca sem acento não encontrou Carteira',
  );
  await avaliar(
    primeiro,
    "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))",
  );
  await esperar(
    primeiro,
    "!!document.querySelector('app-carteira-page') && !document.querySelector('#cash-busca').matches(':popover-open')",
    'Busca não navegou para Carteira',
  );

  await avaliar(primeiro, "document.querySelector('.cash-notificacoes-abrir').focus()");
  await avaliar(primeiro, 'document.activeElement.click()');
  await esperar(primeiro, "document.querySelector('.cash-central').open", 'Central não abriu');
  await clicarFundoDialogo(primeiro, "document.querySelector('.cash-central[open]')");
  await esperar(
    primeiro,
    "document.activeElement.classList.contains('cash-notificacoes-abrir')",
    'Central não restaurou foco',
  );

  // Preferência de notificações persistente.
  await avaliar(primeiro, "document.querySelector('.cash-notificacoes-abrir').click()");
  await esperar(primeiro, "document.querySelector('.cash-central').open", 'Central não reabriu');
  await avaliar(
    primeiro,
    `document.querySelector('.cash-central a[href$="#notificacoes"]').click()`,
  );
  const preferencia = '#notificacoes input[type=checkbox]';
  const preferenciaConsulta = `document.querySelector(${JSON.stringify(preferencia)})`;
  await esperar(
    primeiro,
    `location.hash === '#notificacoes' && document.querySelector('#notificacoes')?.checkVisibility() && !!${preferenciaConsulta}`,
    'Preferências de notificações não abriram',
  );
  const preferenciaInicial = await avaliar(primeiro, preferenciaConsulta + '.checked');
  await avaliar(primeiro, preferenciaConsulta + '.click()');
  await recarregar(primeiro);
  await esperar(
    primeiro,
    "document.querySelector('#notificacoes')?.checkVisibility() && " +
      preferenciaConsulta +
      '?.checked === ' +
      !preferenciaInicial,
    'Preferência de notificações não persistiu',
  );
  await avaliar(primeiro, preferenciaConsulta + '.click()');

  // Modal de novo gasto em viewport pequeno + salto para o conteúdo.
  await navegar('Dashboard');
  await esperar(primeiro, "!!document.querySelector('app-dashboard-page')", 'Dashboard não abriu');
  const abrirGasto =
    "Array.from(document.querySelectorAll('app-dashboard-page button')).find(b => b.textContent.trim() === 'Novo gasto')";
  await primeiro('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 640,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await esperar(primeiro, 'innerWidth === 390', 'Viewport do Dashboard não aplicado');
  await avaliar(primeiro, abrirGasto + '.focus(); ' + abrirGasto + '.click()');
  await esperar(
    primeiro,
    "!!document.querySelector('app-novo-gasto-modal dialog[open]') && document.activeElement?.getAttribute('formControlName') === 'descricao'",
    'Modal de gasto não abriu com foco inicial',
  );
  await avaliar(
    primeiro,
    "document.querySelector('app-novo-gasto-modal dialog').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    primeiro,
    "!document.querySelector('app-novo-gasto-modal dialog[open]') && " +
      abrirGasto +
      ' === document.activeElement',
    'Escape não fechou modal ou não devolveu foco',
  );
  await primeiro('Emulation.clearDeviceMetricsOverride');

  await avaliar(primeiro, "document.querySelector('.cash-pular').focus()");
  const rotaAntesDoSalto = await avaliar(primeiro, 'location.href');
  await avaliar(primeiro, "document.querySelector('.cash-pular').click()");
  await esperar(
    primeiro,
    "document.activeElement?.id === 'conteudo-principal'",
    'Salto para conteúdo não moveu o foco',
  );
  assert.equal(await avaliar(primeiro, 'location.href'), rotaAntesDoSalto, 'Salto alterou a rota');

  // Eventos PWA em Configurações > Sobre.
  await navegar('Configurações');
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-configuracoes-abas')",
    'Ajustes indisponível',
  );
  assert.equal(
    await avaliar(primeiro, "document.querySelectorAll('.cash-configuracoes-abas a').length"),
    4,
  );
  await avaliar(
    primeiro,
    "document.querySelector('.cash-configuracoes-abas a[href$=sobre]').click()",
  );
  await esperar(
    primeiro,
    "document.querySelector('#sobre')?.checkVisibility()",
    'Sobre indisponível',
  );
  assert.equal(
    await avaliar(primeiro, "document.querySelector('#sobre [data-versao]').textContent.trim()"),
    versaoEsperada,
  );
  assert.equal(
    await avaliar(
      primeiro,
      "document.querySelector('#sobre [data-build-commit]')?.getAttribute('data-build-commit') ?? null",
    ),
    buildEsperado.commit,
  );
  await avaliar(
    primeiro,
    `(() => {
    const evento = new Event('beforeinstallprompt', { cancelable: true });
    Object.defineProperties(evento, {
      prompt: { value: async () => {} },
      userChoice: { value: Promise.resolve({ outcome: 'dismissed' }) },
    });
    window.dispatchEvent(evento);
    return evento.defaultPrevented;
  })()`,
  );
  const botaoInstalar =
    "Array.from(document.querySelectorAll('app-configuracoes-page button')).find(b => b.textContent.trim() === 'Instalar aplicativo')";
  await esperar(primeiro, '!!(' + botaoInstalar + ')', 'Instalação disponível não exibida');
  await avaliar(primeiro, '(' + botaoInstalar + ').click()');
  await esperar(
    primeiro,
    "document.querySelector('app-configuracoes-page')?.innerText.includes('Instalação cancelada')",
    'Cancelamento de instalação não comunicado',
  );
  await avaliar(primeiro, "window.dispatchEvent(new Event('appinstalled'))");
  await esperar(
    primeiro,
    "document.querySelector('app-configuracoes-page')?.innerText.includes('Aplicação instalada ou aberta em modo aplicativo')",
    'Estado de instalação não comunicado',
  );
  console.log('PWA: identidade do build e eventos simulados de instalação confirmados.');

  // Matriz responsiva de todas as 6 rotas × 9 viewports (54 combinações).
  const rotas = [
    ['Dashboard', 'app-dashboard-page'],
    ['Fixos', 'app-fixos-page'],
    ['Transações', 'app-transacoes-page'],
    ['Carteira', 'app-carteira-page'],
    ['Planejamento', 'app-planejamento-page'],
    ['Configurações', 'app-configuracoes-page'],
  ];
  const viewports = [320, 390, 768, 1024, 1440, 1920, 2560, 3440].map((width) => ({
    width,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  }));
  viewports.push({
    width: 844,
    height: 390,
    deviceScaleFactor: 1,
    mobile: true,
    screenOrientation: { type: 'landscapePrimary', angle: 90 },
  });
  for (const [rotulo, seletor] of rotas) {
    await navegar(rotulo);
    await esperar(
      primeiro,
      '!!document.querySelector(' + JSON.stringify(seletor) + ')',
      'Rota indisponível: ' + rotulo,
    );
    for (const viewport of viewports) {
      const largura = viewport.width;
      await primeiro('Emulation.setDeviceMetricsOverride', viewport);
      await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport não aplicado');
      await avaliar(
        primeiro,
        'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))',
      );
      const medida = await avaliar(
        primeiro,
        "(() => ({ viewport: document.documentElement.clientWidth, documento: document.documentElement.scrollWidth, ativo: document.querySelector('nav a[aria-current=page]')?.getAttribute('aria-label') ?? document.querySelector('nav a[aria-current=page]')?.getAttribute('title'), titulo: document.querySelector('main h1')?.textContent.trim(), logo: document.querySelector('app-header svg.cash-marca')?.getBoundingClientRect().width, alturaLogo: document.querySelector('app-header svg.cash-marca')?.getBoundingClientRect().height }))()",
      );
      assert.equal(medida.ativo, rotulo, 'Rota ativa incorreta');
      assert.ok(medida.titulo, 'Título principal ausente: ' + rotulo);
      assert.ok(medida.logo >= 36 && medida.alturaLogo >= 36, 'Marca fora das dimensões esperadas');
      assert.ok(
        medida.documento <= medida.viewport + 1,
        'Overflow em ' + rotulo + ' / ' + largura + 'px: ' + JSON.stringify(medida),
      );
      console.log('UI_RESPONSIVA_OK: ' + rotulo + ' / ' + largura + 'px');
    }
  }
  await primeiro('Emulation.clearDeviceMetricsOverride');
  console.log(
    `Matriz responsiva: ${rotas.length * viewports.length} combinações de rota e viewport aprovadas.`,
  );

  // Atualização PWA sem interromper rascunho aberto.
  const manifestoOriginal = JSON.parse(await readFile(resolve(pasta, 'ngsw.json'), 'utf8'));
  estadoServidor.manifestoAtualizado = Buffer.from(
    JSON.stringify({
      ...manifestoOriginal,
      timestamp: manifestoOriginal.timestamp + 1,
      appData: { ...manifestoOriginal.appData, testeAtualizacao: 'segunda-versao' },
    }),
  );
  await navegar('Transações');
  await esperar(
    primeiro,
    "!!document.querySelector('#abrir-transacao')",
    'Transações indisponível',
  );
  await avaliar(primeiro, "document.querySelector('#abrir-transacao').click()");
  await esperar(
    primeiro,
    "!!document.querySelector('#descricao-transacao')",
    'Cadastro indisponível antes da atualização',
  );
  await avaliar(
    primeiro,
    `(() => {
    const campo = document.querySelector('#descricao-transacao');
    campo.value = 'Rascunho não enviado';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`,
  );
  const documentoAntes = await avaliar(primeiro, 'performance.timeOrigin');
  await avaliar(
    primeiro,
    "navigator.serviceWorker.controller.postMessage({ action: 'CHECK_FOR_UPDATES', nonce: 987654321 })",
  );
  await esperar(
    primeiro,
    "document.body.innerText.includes('Nova versão disponível')",
    'Nova versão não anunciada',
  );
  assert.equal(
    await avaliar(primeiro, 'performance.timeOrigin'),
    documentoAntes,
    'Atualização recarregou a página',
  );
  assert.equal(
    await avaliar(primeiro, "document.querySelector('#descricao-transacao').value"),
    'Rascunho não enviado',
    'Atualização perdeu o rascunho',
  );
  await avaliar(
    primeiro,
    "([...document.querySelector('#formulario-transacao').querySelectorAll('button')].find(b => b.textContent.trim() === 'Descartar')).click()",
  );
  await esperar(
    primeiro,
    "!!document.querySelector('app-dialogo-confirmacao dialog[open]')",
    'Confirmação de descarte ausente',
  );
  await avaliar(
    primeiro,
    "document.querySelector('app-dialogo-confirmacao dialog[open] app-botao button').click()",
  );
  await esperar(primeiro, "!document.querySelector('#formulario-transacao')", 'Descarte falhou');
  await recarregar(primeiro);
  await esperar(
    primeiro,
    "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke')",
    'Atualização perdeu transação sincronizada',
  );
  await esperar(
    primeiro,
    "!document.body.innerText.includes('Nova versão disponível')",
    'Aviso não desapareceu após reload',
  );
  await verificarCache(primeiro, pasta);

  // Degradação offline: casca PWA carrega do cache e comunica indisponibilidade sem gravar dados locais.
  estadoServidor.offline = true;
  await recarregar(primeiro);
  await esperar(
    primeiro,
    "location.pathname === '/entrar' && document.body.innerText.includes('Serviço temporariamente indisponível')",
    'Casca PWA offline não comunicou indisponibilidade do servidor',
  );
  await verificarCsp(primeiro);
  estadoServidor.offline = false;
  console.log(
    'PWA_ATUALIZACAO_OK: versão anunciada sem reload, rascunho intacto e casca offline validada.',
  );
  console.log('SMOKE_APLICACAO_OK: modo autenticado, PWA, responsividade e CSP em ' + base);
}
