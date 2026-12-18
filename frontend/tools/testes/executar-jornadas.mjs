import assert from 'node:assert/strict';
import { readFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createDecipheriv, pbkdf2Sync } from 'node:crypto';
import { setTimeout as aguardar } from 'node:timers/promises';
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

/** Jornadas de persistência, concorrência, recuperação, navegação e atualização offline. */
export async function executarJornadas({
  primeiro,
  alvo,
  listar,
  conectar,
  origem,
  url,
  base,
  pasta,
  perfil,
  estadoServidor,
  versaoEsperada,
  buildEsperado,
}) {
  const pronto = "!!document.querySelector('#editar-planejamento')";
  const meta =
    "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '37% da renda'";
  const confirmada =
    "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '37% da renda'";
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
      manifestoPwa.icones.every(
        (i) => i.status === 200 && i.tipo === 'image/svg+xml' && i.tamanho > 0,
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
      "(() => ({ largura: document.documentElement.clientWidth, documento: document.documentElement.scrollWidth, links: [...document.querySelectorAll('nav a')].map(a => ({ altura: a.getBoundingClientRect().height, esquerda: a.getBoundingClientRect().left, direita: a.getBoundingClientRect().right })), ativo: document.querySelector('nav a[aria-current=page]')?.getAttribute('aria-label') }))()",
    );
    assert.ok(
      await avaliar(primeiro, verificarCabecalho),
      'Zonas do cabeçalho se sobrepõem: ' + largura,
    );
    assert.equal(medidas.links.length, 6);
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
  await avaliar(primeiro, "document.querySelector('nav a[aria-label=Configurações]').click()");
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
  for (const largura of [768, 1024, 1280, 1440, 2560, 3440]) {
    await primeiro('Emulation.setDeviceMetricsOverride', {
      width: largura,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport não aplicado');
    await esperar(primeiro, verificarCabecalho, 'Menu superior inválido em ' + largura);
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
  await avaliar(primeiro, "document.querySelector('nav a[aria-label=Planejamento]').click()");
  await esperar(primeiro, pronto, 'Planejamento não reabriu');
  await primeiro('Emulation.clearDeviceMetricsOverride');
  await avaliar(primeiro, abrirMetas);
  await avaliar(
    primeiro,
    "(() => { const campo = document.querySelector('#metaEconomiaPorcentagem'); for (const valor of ['35', '36', '37']) { campo.value = valor; campo.dispatchEvent(new Event('input', { bubbles: true })); campo.dispatchEvent(new Event('change', { bubbles: true })); } return true; })()",
  );
  await avaliar(primeiro, "document.querySelector('nav a[aria-label=Carteira]').click()");
  await esperar(
    primeiro,
    "!!document.querySelector('app-carteira-page')",
    'Navegação não aguardou a gravação do planejamento',
  );
  await avaliar(primeiro, "document.querySelector('nav a[aria-label=Planejamento]').click()");
  await esperar(primeiro, meta, 'Último valor não foi preservado ao sair do planejamento');
  await esperar(primeiro, confirmada, 'Configuração não confirmada pela interface');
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
  await esperar(
    primeiro,
    "!!document.querySelector('#painel-objetivo') && document.querySelector('#abrir-simulador')?.checkVisibility() && !document.querySelector('app-simulador-objetivo')",
    'Simulador deve estar disponível sob demanda',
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
    "!!document.querySelector('app-simulador-objetivo dialog[open] #renda-simulada')",
    'Personalização do cenário não abriu',
  );
  await avaliar(primeiro, "document.querySelector('#renda-simulada').focus()");
  await esperar(
    primeiro,
    "document.activeElement.id === 'renda-simulada'",
    'Simulador não está acessível pelo teclado',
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
    "[...document.querySelectorAll('app-simulador-objetivo dialog button')].find(b => b.textContent.trim() === 'Concluir personalização').click()",
  );
  await esperar(
    primeiro,
    "!document.querySelector('app-simulador-objetivo dialog[open]') && document.activeElement.id === 'personalizar-cenario'",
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
  await esperar(
    primeiro,
    "!document.querySelector('#edicao-planejamento dialog[open]')",
    'Modal não fechou após conferência',
  );
  assert.equal(await avaliar(primeiro, confirmada), true);
  assert.equal(await avaliar(primeiro, "document.querySelector('.cash-conquista') === null"), true);
  assert.equal(
    await avaliar(
      primeiro,
      "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))",
    ),
    true,
  );
  await recarregar(primeiro);
  await esperar(primeiro, confirmada, 'Simulação alterou a meta persistida após recarga');
  await esperar(
    primeiro,
    abrirSimulador + '?.checkVisibility() && !document.querySelector("app-simulador-objetivo")',
    'Simulador foi aberto indevidamente após recarga',
  );
  await avaliar(primeiro, abrirSimulador + '.focus(); ' + abrirSimulador + '.click()');
  await esperar(
    primeiro,
    '!!' +
      dialogoSimulador +
      "?.querySelector('#percentual-exato') && !document.querySelector('app-simulador-objetivo dialog[open]')",
    'Simulador não reabriu a partir do plano salvo',
  );
  await avaliar(primeiro, fecharSimulador);
  await esperar(primeiro, '!' + dialogoSimulador, 'Simulador não fechou após recarga');
  await avaliar(primeiro, abrirMetas);
  assert.equal(
    await avaliar(primeiro, lerPlano),
    planoAntes,
    'Simulação persistiu dados hipotéticos',
  );
  console.log('Simulador isolado da gravação, do progresso real e da recarga.');

  const nova = await primeiro('Target.createTarget', { url });
  const alvoSegundo = (await listar()).find((item) => item.id === nova.targetId);
  if (!alvoSegundo) throw new Error('Segunda aba indisponível.');
  const segundo = await conectar(alvoSegundo);
  await esperar(
    segundo,
    "document.body?.innerText.includes('outra aba')",
    'Segunda aba não foi bloqueada',
  );
  console.log('Acesso concorrente bloqueado entre abas reais.');

  // Encerrar a aba de verdade: navegar para about:blank não comprova a
  // destruição do documento/Worker anterior (por exemplo, com BFCache).
  const fechamento = await segundo('Target.closeTarget', { targetId: alvo.id });
  assert.equal(fechamento.success, true, 'Chrome não confirmou fechamento da primeira aba');
  const limiteFechamento = Date.now() + 10000;
  while ((await listar()).some((item) => item.id === alvo.id)) {
    if (Date.now() >= limiteFechamento) throw new Error('Primeira aba permaneceu aberta');
    await aguardar(100);
  }
  await segundo('Page.bringToFront');
  const consultarLocks =
    "navigator.locks.query().then(estado => ({ held: estado.held.filter(l => l.name === 'csharp-cash-sqlite').length, pending: estado.pending.filter(l => l.name === 'csharp-cash-sqlite').length }))";
  await esperar(
    segundo,
    consultarLocks + '.then(estado => estado.held === 0 && estado.pending === 0)',
    'Web Lock não liberado após fechamento da primeira aba',
  );
  console.log('Primeira aba encerrada e Web Lock liberado, antes de solicitar nova abertura.');
  await avaliar(
    segundo,
    "Array.from(document.querySelectorAll('app-root button')).find(b => b.textContent.trim() === 'Tentar novamente').click()",
  );
  try {
    await esperar(segundo, pronto, 'Nova tentativa após liberação não abriu');
  } catch (erro) {
    console.error(
      'Web Locks após falha: ' +
        JSON.stringify(await avaliar(segundo, consultarLocks).catch(() => null)),
    );
    throw erro;
  }
  const locksReabertos = await avaliar(segundo, consultarLocks);
  assert.equal(locksReabertos.held, 1, 'Banco reaberto sem lock exclusivo');
  assert.equal(locksReabertos.pending, 0, 'Lock inesperadamente pendente após reabertura');
  await esperar(segundo, meta, 'Configuração perdida após troca de aba');
  await esperar(segundo, confirmada, 'Configuração não hidratada');
  console.log('Acesso recuperado e configuração preservada.');

  await recarregar(segundo);
  await esperar(segundo, pronto, 'Aplicação não abriu após reload');
  await esperar(segundo, meta, 'Configuração perdida após reload');
  await esperar(segundo, confirmada, 'Configuração não hidratada após reload');
  await esperar(
    segundo,
    '!!navigator.serviceWorker.controller',
    'Service Worker não assumiu controle',
  );
  console.log('Reload com configuração preservada e PWA controlada.');

  await verificarCache(segundo, process.env.CASH_PWA_ANTERIOR || pasta);
  estadoServidor.offline = true;
  await recarregar(segundo);
  await esperar(segundo, pronto, 'Aplicação não abriu offline');
  await verificarCsp(segundo);
  console.log('CSP ativa online e offline: script inline e conexão não autorizada bloqueados.');
  await esperar(segundo, meta, 'Configuração perdida offline');
  await avaliar(segundo, abrirMetas);
  await avaliar(
    segundo,
    "(() => { const campo = document.querySelector('#metaEconomiaPorcentagem'); campo.value = '42'; campo.dispatchEvent(new Event('input', { bubbles: true })); campo.dispatchEvent(new Event('change', { bubbles: true })); return true; })()",
  );
  await esperar(
    segundo,
    "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '42% da renda' && !!document.querySelector('app-planejamento-page .cash-gravacao[data-estado=salvo]')",
    'Gravação offline não confirmada',
  );
  assert.equal(
    await avaliar(segundo, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"),
    true,
    'Gravação offline confirmada não deve bloquear recarga',
  );
  for (let ciclo = 1; ciclo <= 3; ciclo++) {
    await recarregar(segundo);
    try {
      await esperar(segundo, pronto, 'Banco não reabriu offline após reload ' + ciclo);
    } catch (erro) {
      console.error(
        'Web Locks após falha de reabertura offline: ' +
          JSON.stringify(await avaliar(segundo, consultarLocks).catch(() => null)),
      );
      throw erro;
    }
    await esperar(
      segundo,
      "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '42% da renda'",
      'Gravação offline perdida após reload ' + ciclo,
    );
    const locksOffline = await avaliar(segundo, consultarLocks);
    assert.deepEqual(
      locksOffline,
      { held: 1, pending: 0 },
      'Exclusividade divergente após reload offline ' + ciclo,
    );
  }
  console.log(
    'Três reloads offline: banco reaberto, gravação confirmada e lock exclusivo preservado.',
  );
  // O formulário deve rejeitar valores fora do limite antes da gravação.
  // Testar também a falha real de persistência quando a soma exceder o limite.
  await avaliar(
    segundo,
    "Array.from(document.querySelectorAll('nav a')).find(a => a.getAttribute('aria-label') === 'Transações').click()",
  );
  await esperar(
    segundo,
    'location.pathname === ' + JSON.stringify(base + 'transacoes'),
    'Menu não navegou para Transações offline',
  );
  await esperar(
    segundo,
    "!!document.querySelector('#abrir-transacao')",
    'Transações não abriu offline',
  );
  await esperar(
    segundo,
    "!!document.querySelector('#abrir-transacao')",
    'Formulário de transação indisponível após navegação',
  );
  await avaliar(
    segundo,
    "(() => { if (!document.querySelector('#formulario-transacao')) document.querySelector('#abrir-transacao').click(); })()",
  );
  await esperar(
    segundo,
    "!!document.querySelector('#formulario-transacao')",
    'Formulário de transação não abriu',
  );
  // Seletor compartilhado dentro de diálogo: seleção por ID e retorno de foco.
  const seletorPagamento = 'app-pagamento-select .cash-seletor-gatilho';
  await avaliar(segundo, `document.querySelector('${seletorPagamento}').click()`);
  await esperar(
    segundo,
    "!!document.querySelector('app-pagamento-select dialog[open]')",
    'Seletor de pagamento não abriu',
  );
  await avaliar(
    segundo,
    "document.querySelector('app-pagamento-select button[data-valor=PIX]').click()",
  );
  await esperar(
    segundo,
    `document.querySelector('${seletorPagamento}').innerText.includes('Pix') && !document.querySelector('app-pagamento-select dialog[open]')`,
    'Seleção não foi aplicada',
  );
  await avaliar(segundo, `document.querySelector('${seletorPagamento}').click()`);
  await esperar(
    segundo,
    "document.querySelector('app-pagamento-select button[data-valor=PIX]')?.getAttribute('aria-pressed') === 'true'",
    'Seleção não foi preservada',
  );
  await avaliar(
    segundo,
    "document.querySelector('app-pagamento-select dialog').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    segundo,
    `!document.querySelector('app-pagamento-select dialog[open]') && document.activeElement === document.querySelector('${seletorPagamento}')`,
    'Escape não retornou foco ao seletor',
  );
  await avaliar(segundo, `document.querySelector('${seletorPagamento}').click()`);
  await avaliar(
    segundo,
    "document.querySelector('app-pagamento-select button[data-valor=DINHEIRO]').click()",
  );
  // Abrir o calendário real e verificar células vazias sem chaves duplicadas.
  await avaliar(
    segundo,
    "document.querySelector('app-transacoes-page form app-input-data button[aria-expanded]').click()",
  );
  await esperar(
    segundo,
    "!!document.querySelector('app-transacoes-page form app-input-data .grid-cols-7')",
    'Calendário não abriu',
  );
  await esperar(
    segundo,
    "document.activeElement?.matches('.cash-calendario-dias button[aria-pressed=true]')",
    'Calendário não focou a data selecionada',
  );
  await avaliar(
    segundo,
    'document.querySelector(\'app-transacoes-page form app-input-data button[aria-label$=", selecionar ano"]\').click()',
  );
  await esperar(
    segundo,
    "document.activeElement?.matches('.cash-calendario-opcoes button[aria-pressed=true]')",
    'Seleção de ano perdeu o foco',
  );
  await avaliar(segundo, 'document.activeElement.click()');
  await esperar(
    segundo,
    "document.activeElement?.matches('.cash-calendario-opcoes button[aria-pressed=true]') && document.activeElement.textContent.trim().length === 3",
    'Seleção de mês perdeu o foco',
  );
  await avaliar(
    segundo,
    "document.querySelector('app-transacoes-page form app-input-data dialog').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    segundo,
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
  await avaliar(segundo, enviar);
  await esperar(
    segundo,
    "document.querySelector('app-transacoes-page form app-mensagem-erro')?.innerText.includes('Campo obrigatório')",
    'Validação obrigatória não exibida após envio vazio',
  );
  await avaliar(segundo, preencher('999999999999999999'));
  await avaliar(segundo, enviar);
  await esperar(
    segundo,
    "document.querySelector('#formulario-transacao')?.innerText.includes('Informe um valor monetário válido dentro do limite permitido')",
    'Validação monetária não exibida no formulário',
  );
  await esperar(
    segundo,
    "document.querySelector('#formulario-transacao app-input-moeda input')?.value === '999999999999999999'",
    'Valor inválido não preservado para correção',
  );
  await esperar(
    segundo,
    "document.querySelector('app-transacoes-page input[placeholder]').value === 'Compra fictícia smoke'",
    'Formulário perdido após rejeição',
  );
  await esperar(
    segundo,
    "document.body.innerText.includes('Nenhuma transação encontrada.')",
    'Transação inválida apareceu no histórico',
  );
  await avaliar(segundo, preencher('1234'));
  await avaliar(segundo, enviar);
  await esperar(
    segundo,
    "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke')",
    'Nova tentativa não gravou',
  );
  await esperar(
    segundo,
    "!document.querySelector('#formulario-transacao')",
    'Modal não fechou após confirmação',
  );
  await esperar(
    segundo,
    "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))",
    'Transação salva deixou proteção de saída ativa',
  );
  await avaliar(segundo, "document.querySelector('#abrir-transacao').click()");
  await esperar(
    segundo,
    "document.querySelector('#descricao-transacao')?.value === ''",
    'Formulário não limpou após confirmação',
  );
  // Este valor é válido individualmente, mas somado aos 1234 centavos já
  // persistidos supera o limite global. Exercitar a falha real no Worker.
  await avaliar(segundo, preencher('4503599627370400', 'Compra excedente smoke'));
  await avaliar(segundo, enviar);
  await esperar(
    segundo,
    "document.body.innerText.includes('Não foi possível salvar. Tente novamente.')",
    'Falha real de persistência não comunicada',
  );
  await esperar(
    segundo,
    "document.querySelector('#descricao-transacao')?.value === 'Compra excedente smoke'",
    'Rascunho perdido após rollback',
  );
  await avaliar(
    segundo,
    "([...document.querySelector('#formulario-transacao').querySelectorAll('button')].find(b => b.textContent.trim() === 'Descartar')).click()",
  );
  await esperar(
    segundo,
    "!!document.querySelector('app-dialogo-confirmacao dialog[open]')",
    'Confirmação de descarte não abriu após falha de gravação',
  );
  await avaliar(
    segundo,
    "document.querySelector('app-dialogo-confirmacao dialog[open] app-botao button').click()",
  );
  await esperar(
    segundo,
    "!document.querySelector('#formulario-transacao')",
    'Modal não fechou antes do reload',
  );
  await esperar(
    segundo,
    "document.body.innerText.includes('Compra fictícia smoke') && !document.body.innerText.includes('Compra excedente smoke')",
    'Rollback não preservou exclusivamente a transação confirmada',
  );
  await recarregar(segundo);
  await esperar(
    segundo,
    "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke')",
    'Transação perdida após reload',
  );

  await avaliar(
    segundo,
    "document.querySelector('.cash-transacao-linha app-menu-acoes .cash-menu-gatilho').focus(); document.querySelector('.cash-transacao-linha app-menu-acoes .cash-menu-gatilho').click()",
  );
  await esperar(
    segundo,
    "!!document.querySelector('.cash-transacao-linha .cash-menu-acoes:popover-open [data-acao=excluir]')",
    'Menu da transação não abriu',
  );
  await avaliar(
    segundo,
    "document.querySelector('.cash-transacao-linha .cash-menu-acoes:popover-open [data-acao=excluir]').click()",
  );
  const confirmacaoExclusao = 'app-dialogo-confirmacao dialog[open]';
  await esperar(
    segundo,
    `document.activeElement === document.querySelector('${confirmacaoExclusao} [data-foco-inicial]')`,
    'A confirmação de exclusão precisa iniciar com foco em Cancelar',
  );
  await avaliar(
    segundo,
    `document.querySelector('${confirmacaoExclusao}').dispatchEvent(new Event('cancel', { cancelable: true }))`,
  );
  await esperar(
    segundo,
    `!document.querySelector('${confirmacaoExclusao}') && document.activeElement.matches('.cash-transacao-linha .cash-menu-gatilho') && document.body.innerText.includes('Compra fictícia smoke')`,
    'Cancelar a exclusão deve preservar a transação e devolver o foco',
  );
  await avaliar(segundo, "document.querySelector('#abrir-transacao').click()");
  await esperar(
    segundo,
    "!!document.querySelector('#descricao-transacao')",
    'Cadastro não abriu para validar descarte',
  );
  await avaliar(
    segundo,
    "(() => { const campo = document.querySelector('#descricao-transacao'); campo.value = 'Rascunho descartável'; campo.dispatchEvent(new Event('input', { bubbles: true })); [...campo.closest('dialog').querySelectorAll('button')].find(b => b.textContent.trim() === 'Descartar').click(); })()",
  );
  await esperar(
    segundo,
    `document.querySelectorAll('dialog[open]').length === 2 && !!document.querySelector('${confirmacaoExclusao}')`,
    'A confirmação precisa sobrepor o formulário',
  );
  await avaliar(
    segundo,
    `document.querySelector('${confirmacaoExclusao}').dispatchEvent(new Event('cancel', { cancelable: true }))`,
  );
  await esperar(
    segundo,
    `!document.querySelector('${confirmacaoExclusao}') && document.querySelector('#descricao-transacao')?.value === 'Rascunho descartável'`,
    'Escape deve fechar só a confirmação e preservar o rascunho',
  );
  await avaliar(
    segundo,
    "([...document.querySelector('#formulario-transacao').querySelectorAll('button')].find(b => b.textContent.trim() === 'Descartar')).click()",
  );
  await esperar(
    segundo,
    `!!document.querySelector('${confirmacaoExclusao}')`,
    'Confirmação de descarte não reabriu',
  );
  await avaliar(
    segundo,
    `document.querySelector('${confirmacaoExclusao} app-botao button').click()`,
  );
  await esperar(
    segundo,
    "!document.querySelector('#formulario-transacao')",
    'Descarte confirmado deve fechar o formulário',
  );

  await esperar(
    segundo,
    "document.querySelector('app-transacoes-page')?.innerText.includes('12,34')",
    'Valor persistido divergente',
  );
  console.log(
    'Validação monetária no formulário, falha real de persistência, rascunho, rollback, nova tentativa e reload aprovados.',
  );
  // Confirma o download real em perfil descartável, sem depender de toast de sucesso.
  const downloads = resolve(perfil, 'downloads-smoke');
  await mkdir(downloads);
  await segundo('Browser.setDownloadBehavior', {
    behavior: 'allow',
    downloadPath: downloads,
    eventsEnabled: true,
  });
  await avaliar(
    segundo,
    "Array.from(document.querySelectorAll('nav a')).find(a => a.getAttribute('aria-label') === 'Configurações').click()",
  );
  await esperar(
    segundo,
    "!!document.querySelector('app-configuracoes-page button')",
    'Configurações não abriu offline',
  );
  const senhaTeste = 'Senha fictícia exclusiva smoke 27!';
  const preencherSenha = async (id, senha = senhaTeste) => {
    await avaliar(
      segundo,
      `(() => {
      const campo = document.getElementById(${JSON.stringify(id)});
      if (!(campo instanceof HTMLInputElement)) throw new Error('Campo de senha ausente');
      campo.value = ${JSON.stringify(senha)};
      campo.dispatchEvent(new Event('input', { bubbles: true }));
    })()`,
    );
  };
  const dialogoSenha = "document.querySelector('app-senha-backup dialog[open]')";
  const botaoJornada = (rotulo) =>
    `Array.from((${dialogoSenha}).querySelectorAll('button')).find(b => b.textContent.trim() === ${JSON.stringify(rotulo)})`;
  const clicarJornada = async (rotulo) => {
    const botao = botaoJornada(rotulo);
    await esperar(
      segundo,
      '!!' + botao + ' && !' + botao + '.disabled',
      'Ação indisponível na jornada: ' + rotulo,
    );
    await avaliar(segundo, botao + '.click()');
  };
  const abrirBackup =
    "Array.from(document.querySelectorAll('#backup-dados button')).find(b => b.textContent.trim() === 'Criar backup')";
  assert.equal(
    await avaliar(segundo, "document.querySelector('#senha-backup-manual') === null"),
    true,
    'Senha exposta fora da jornada',
  );
  await avaliar(segundo, abrirBackup + '.focus(); ' + abrirBackup + '.click()');
  await esperar(segundo, '!!' + dialogoSenha, 'Jornada de backup não abriu');
  await preencherSenha('senha-backup-manual', 'senha antiga 12');
  await esperar(
    segundo,
    botaoJornada('Continuar') + '?.disabled',
    'Senha antiga não deveria criar novo backup',
  );
  await avaliar(
    segundo,
    dialogoSenha + ".dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    segundo,
    '!' + dialogoSenha + ' && document.activeElement === ' + abrirBackup,
    'Cancelar senha não fechou ou devolveu foco',
  );
  await avaliar(segundo, abrirBackup + '.click()');
  await esperar(
    segundo,
    "document.getElementById('senha-backup-manual')?.value === ''",
    'Senha anterior permaneceu após cancelar',
  );
  await preencherSenha('senha-backup-manual');
  await esperar(
    segundo,
    "document.querySelectorAll('#senha-backup-manual-requisitos li[data-valido=true]').length === 5 && !" +
      botaoJornada('Continuar') +
      '.disabled',
    'Requisitos não habilitaram continuação',
  );
  await avaliar(segundo, dialogoSenha + '.querySelector(\'[aria-label="Mostrar senha"]\').click()');
  await esperar(
    segundo,
    "document.getElementById('senha-backup-manual').type === 'text'",
    'Exibir senha não funcionou',
  );
  await avaliar(segundo, dialogoSenha + '.querySelector(\'[aria-label="Ocultar senha"]\').click()');
  await esperar(
    segundo,
    "document.getElementById('senha-backup-manual').type === 'password'",
    'Ocultar senha não funcionou',
  );
  for (const largura of [320, 390, 1440]) {
    await segundo('Emulation.setDeviceMetricsOverride', {
      width: largura,
      height: 640,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await esperar(
      segundo,
      `innerWidth === ${largura} && (() => {
      const d = ${dialogoSenha};
      const caixa = d.getBoundingClientRect();
      const acao = d.querySelector('.cash-dialogo-rodape button').getBoundingClientRect();
      return caixa.left >= -1 && caixa.right <= innerWidth + 1 && caixa.top >= -1 && caixa.bottom <= innerHeight + 1 &&
        d.scrollWidth <= d.clientWidth + 1 && acao.bottom <= innerHeight + 1 && acao.height >= 44 &&
        (innerWidth >= 768 || (Math.abs(caixa.width - innerWidth) <= 1 && Math.abs(caixa.height - visualViewport.height) <= 1));
    })()`,
      'Jornada fora da área útil: ' + largura,
    );
  }
  await clicarJornada('Continuar');
  await esperar(
    segundo,
    "!!document.getElementById('confirmar-senha-backup-manual') && !document.getElementById('senha-backup-manual')",
    'Segunda etapa não substituiu a primeira',
  );
  await preencherSenha('confirmar-senha-backup-manual', 'senha antiga 12');
  await esperar(
    segundo,
    botaoJornada('Gerar backup criptografado') + '?.disabled',
    'Confirmação divergente não bloqueou geração',
  );
  await clicarJornada('Voltar');
  await esperar(
    segundo,
    `document.getElementById('senha-backup-manual')?.value === ${JSON.stringify(senhaTeste)}`,
    'Voltar perdeu a senha em memória',
  );
  await clicarJornada('Continuar');
  await preencherSenha('confirmar-senha-backup-manual');
  await esperar(
    segundo,
    botaoJornada('Gerar backup criptografado') + '?.disabled',
    'Geração liberada sem ciência da responsabilidade',
  );
  await avaliar(segundo, dialogoSenha + ".querySelector('input[type=checkbox]').click()");
  for (const largura of [320, 390, 1440]) {
    await segundo('Emulation.setDeviceMetricsOverride', {
      width: largura,
      height: 640,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await esperar(
      segundo,
      `innerWidth === ${largura} && (() => {
      const d = ${dialogoSenha};
      const caixa = d.getBoundingClientRect();
      const acao = d.querySelector('.cash-dialogo-rodape button[type=submit]').getBoundingClientRect();
      return caixa.left >= -1 && caixa.right <= innerWidth + 1 && caixa.bottom <= innerHeight + 1 &&
        d.scrollWidth <= d.clientWidth + 1 && acao.bottom <= innerHeight + 1 && acao.height >= 44;
    })()`,
      'Confirmação fora da área útil: ' + largura,
    );
  }
  await segundo('Emulation.clearDeviceMetricsOverride');
  await clicarJornada('Gerar backup criptografado');
  const seletorDownload = 'app-configuracoes-page a[download]';
  await esperar(segundo, `!!document.querySelector('${seletorDownload}')`, 'Backup não preparado');
  await esperar(
    segundo,
    "document.getElementById('senha-backup-manual') === null && document.getElementById('confirmar-senha-backup-manual') === null",
    'Campos de senha permaneceram após geração',
  );
  const posicao = await avaliar(
    segundo,
    `(() => {
    const link = document.querySelector('${seletorDownload}');
    link.scrollIntoView({ block: 'center' });
    const r = link.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`,
  );
  await segundo('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    ...posicao,
    button: 'left',
    clickCount: 1,
  });
  await segundo('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    ...posicao,
    button: 'left',
    clickCount: 1,
  });
  await esperar(
    segundo,
    "document.querySelector('app-configuracoes-page').innerText.includes('Download solicitado:')",
    'Download não solicitado pela interface',
  );
  const nomeEsperado = await avaliar(
    segundo,
    `document.querySelector('${seletorDownload}').download`,
  );
  assert.ok(nomeEsperado.startsWith('csharp-cash-') && nomeEsperado.endsWith('.cashbackup'));
  let nome;
  const limiteDownload = Date.now() + 30000;
  while (!nome && Date.now() < limiteDownload) {
    nome = (await readdir(downloads)).find((arquivo) => arquivo === nomeEsperado);
    if (!nome) await aguardar(200);
  }
  assert.ok(
    nome,
    'Arquivo .cashbackup não baixado pelo Chrome. Encontrados: ' +
      (await readdir(downloads)).join(', '),
  );
  const decifrar = (bytes) => {
    assert.equal(bytes.subarray(0, 8).toString(), 'CASHBKP1');
    const chave = pbkdf2Sync(senhaTeste, bytes.subarray(8, 24), 600000, 32, 'sha256');
    const decifrador = createDecipheriv('aes-256-gcm', chave, bytes.subarray(24, 36));
    decifrador.setAAD(bytes.subarray(0, 36));
    decifrador.setAuthTag(bytes.subarray(-16));
    return Buffer.concat([decifrador.update(bytes.subarray(36, -16)), decifrador.final()]);
  };
  const sqliteConferido = resolve(downloads, 'conferencia-ficticia.db');
  await writeFile(sqliteConferido, decifrar(await readFile(resolve(downloads, nome))));
  const copia = new DatabaseSync(sqliteConferido, { readOnly: true });
  try {
    assert.equal(copia.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(copia.prepare('PRAGMA application_id').get().application_id, 0x43415348);
    assert.equal(
      copia.prepare('SELECT meta_economia_porcentagem FROM configuracoes').get()
        .meta_economia_porcentagem,
      42,
    );
    const transacao = copia.prepare('SELECT descricao, valor_centavos FROM transacoes').get();
    assert.equal(transacao.descricao, 'Compra fictícia smoke');
    assert.equal(transacao.valor_centavos, 1234);
  } finally {
    copia.close();
  }
  await clicarJornada('Concluir');
  await esperar(
    segundo,
    '!' + dialogoSenha + ' && document.activeElement === ' + abrirBackup,
    'Conclusão não fechou a jornada ou devolveu foco',
  );
  console.log(
    'Jornada de senha, backup criptografado offline, decriptação independente e SQLite nativo aprovados.',
  );

  // O seletor é simulado; o handle de pasta OPFS, escrita e IndexedDB são reais.
  const clicarDestino = async (rotulo) =>
    avaliar(
      segundo,
      `(() => {
    const botao = [...document.querySelectorAll('app-destino-backup button')]
      .find(b => b.textContent.trim() === ${JSON.stringify(rotulo)});
    if (!botao || botao.disabled) throw new Error('Ação indisponível: ' + ${JSON.stringify(rotulo)});
    botao.click();
    return true;
  })()`,
    );
  const esperarDestino = (texto) =>
    esperar(
      segundo,
      `document.querySelector('app-destino-backup')?.innerText.includes(${JSON.stringify(texto)})`,
      texto,
    );
  const contarCopias = () =>
    avaliar(
      segundo,
      `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke');
    let total = 0;
    for await (const arquivo of pasta.values()) if (arquivo.name.endsWith('.cashbackup')) total++;
    return total;
  })()`,
    );
  await esperarDestino('Nenhuma pasta vinculada.');
  await esperar(
    segundo,
    "Array.from(document.querySelectorAll('app-destino-backup button')).some(b => b.textContent.trim() === 'Escolher pasta' && !b.disabled)",
    'Seletor indisponível',
  );
  await avaliar(
    segundo,
    "window.showDirectoryPicker = async () => { throw new DOMException('Cancelado', 'AbortError'); }",
  );
  await clicarDestino('Escolher pasta');
  await esperarDestino('Seleção cancelada.');
  await avaliar(
    segundo,
    `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke', { create: true });
    window.showDirectoryPicker = async () => pasta;
    return true;
  })()`,
  );
  await clicarDestino('Escolher pasta');
  await esperarDestino('Pasta vinculada.');
  await esperarDestino('Acesso autorizado');
  await clicarDestino('Configurar proteção');
  await esperar(
    segundo,
    "!!document.getElementById('senha-backup-automatico')",
    'Configuração da proteção não abriu',
  );
  await preencherSenha('senha-backup-automatico');
  await clicarJornada('Continuar');
  await esperar(
    segundo,
    "!!document.getElementById('confirmar-senha-backup-automatico')",
    'Confirmação automática indisponível',
  );
  await preencherSenha('confirmar-senha-backup-automatico');
  await avaliar(segundo, dialogoSenha + ".querySelector('input[type=checkbox]').click()");
  await clicarJornada('Ativar proteção');
  await clicarJornada('Concluir');
  await esperar(segundo, '!' + dialogoSenha, 'Jornada automática não fechou');
  await esperarDestino('Automático — Gravado e conferido');
  await esperarDestino('Última cópia confirmada:');
  assert.equal(await contarCopias(), 1);
  await recarregar(segundo);
  await esperarDestino('destino-ui-smoke');
  await esperarDestino('Desbloqueie o backup nesta sessão');
  await clicarDestino('Desbloquear proteção');
  await esperar(
    segundo,
    "!!document.getElementById('senha-backup-automatico') && !document.getElementById('confirmar-senha-backup-automatico')",
    'Desbloqueio deve pedir somente a senha original',
  );
  await preencherSenha('senha-backup-automatico');
  await clicarJornada('Desbloquear backup');
  await clicarJornada('Concluir');
  await esperar(segundo, '!' + dialogoSenha, 'Desbloqueio não fechou');
  await esperarDestino('Proteção criptográfica desbloqueada');
  await esperar(
    segundo,
    "Array.from(document.querySelectorAll('app-destino-backup button')).some(b => b.textContent.trim() === 'Verificar backup agora' && !b.disabled)",
    'Backup não encerrou',
  );
  await clicarDestino('Verificar backup agora');
  await esperarDestino('O backup já está atualizado.');
  assert.equal(await contarCopias(), 1, 'Backup duplicado sem alterações.');
  const redefinirBackup =
    "Array.from(document.querySelectorAll('app-destino-backup button')).find(b => b.textContent.trim() === 'Esqueci a senha de recuperação')";
  const dialogoRedefinicao =
    "document.querySelector('app-destino-backup app-dialogo-adaptativo dialog[open]')";
  await avaliar(segundo, redefinirBackup + '.focus(); ' + redefinirBackup + '.click()');
  await esperar(segundo, '!!' + dialogoRedefinicao, 'Diálogo de redefinição não abriu');
  assert.ok(
    await avaliar(segundo, dialogoRedefinicao + ".querySelector('app-botao button').disabled"),
    'Redefinição permitida sem confirmação',
  );
  await avaliar(segundo, dialogoRedefinicao + ".querySelector('input[type=checkbox]').click()");
  await esperar(
    segundo,
    '!' + dialogoRedefinicao + ".querySelector('app-botao button').disabled",
    'Confirmação não habilitou redefinição',
  );
  await avaliar(
    segundo,
    dialogoRedefinicao + ".dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    segundo,
    '!' + dialogoRedefinicao + ' && document.activeElement === ' + redefinirBackup,
    'Cancelar redefinição não devolveu o foco',
  );
  await clicarDestino('Esqueci a senha de recuperação');
  await esperar(
    segundo,
    dialogoRedefinicao +
      "?.querySelector('app-botao button').disabled && !" +
      dialogoRedefinicao +
      ".querySelector('input[type=checkbox]').checked",
    'Confirmação antiga foi mantida',
  );
  await avaliar(
    segundo,
    dialogoRedefinicao + ".dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(segundo, '!' + dialogoRedefinicao, 'Redefinição não fechou');
  assert.equal(await contarCopias(), 1, 'Cancelar redefinição alterou arquivos');
  await esperarDestino('Proteção criptográfica desbloqueada');
  const conteudo = await avaliar(
    segundo,
    `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke');
    for await (const entrada of pasta.values()) {
      if (entrada.kind !== 'file' || !entrada.name.endsWith('.cashbackup')) continue;
      const bytes = new Uint8Array(await (await entrada.getFile()).arrayBuffer());
      return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
    }
    throw new Error('Cópia ausente');
  })()`,
  );
  const caminhoExterno = resolve(downloads, 'destino-verificado.db');
  await writeFile(caminhoExterno, decifrar(Buffer.from(conteudo, 'base64')));
  const externo = new DatabaseSync(caminhoExterno, { readOnly: true });
  try {
    assert.equal(externo.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(
      externo.prepare('SELECT valor_centavos FROM transacoes').get().valor_centavos,
      1234,
    );
  } finally {
    externo.close();
  }

  // Revogação simulada no protótipo do handle; a aplicação não deve alterar a pasta.
  await avaliar(
    segundo,
    `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke');
    const prototipo = Object.getPrototypeOf(pasta);
    const original = pasta.queryPermission;
    Object.defineProperty(prototipo, 'queryPermission', {
      configurable: true,
      value: function (opcoes) {
        return this.name === 'destino-ui-smoke' ? Promise.resolve('denied') : original.call(this, opcoes);
      },
    });
    document.dispatchEvent(new Event('visibilitychange'));
  })()`,
  );
  await esperarDestino('Automático — Sem permissão');
  await esperarDestino('Autorize novamente a pasta');
  assert.equal(await contarCopias(), 1, 'Pasta alterada após revogação.');
  await recarregar(segundo);
  await esperarDestino('destino-ui-smoke');
  await esperar(
    segundo,
    "Array.from(document.querySelectorAll('app-destino-backup button')).some(b => b.textContent.trim() === 'Desvincular pasta' && !b.disabled)",
    'Pasta indisponível',
  );
  await clicarDestino('Desvincular pasta');
  await esperarDestino('Pasta desvinculada.');
  assert.equal(await contarCopias(), 1, 'Desvinculação apagou cópia.');
  await recarregar(segundo);
  await esperarDestino('Nenhuma pasta vinculada.');
  await avaliar(
    segundo,
    `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke');
    window.showDirectoryPicker = async () => pasta;
    return true;
  })()`,
  );
  await clicarDestino('Escolher pasta');
  await esperarDestino('Pasta vinculada.');
  await esperar(
    segundo,
    redefinirBackup + ' && !' + redefinirBackup + '.disabled',
    'Redefinição indisponível após vincular pasta',
  );
  await clicarDestino('Esqueci a senha de recuperação');
  await esperar(segundo, '!!' + dialogoRedefinicao, 'Redefinição não abriu para confirmação');
  await avaliar(segundo, dialogoRedefinicao + ".querySelector('input[type=checkbox]').click()");
  await esperar(
    segundo,
    '!' + dialogoRedefinicao + ".querySelector('app-botao button').disabled",
    'Redefinição não habilitou',
  );
  await clicarDestino('Redefinir proteção');
  await esperar(segundo, '!' + dialogoRedefinicao, 'Redefinição não concluiu');
  await esperarDestino('Proteção redefinida.');
  await esperarDestino('Nenhuma pasta vinculada.');
  assert.equal(await contarCopias(), 1, 'Redefinição apagou ou criou cópia');
  const conteudoAposRedefinir = await avaliar(
    segundo,
    `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke');
    for await (const entrada of pasta.values()) {
      if (entrada.kind !== 'file' || !entrada.name.endsWith('.cashbackup')) continue;
      return btoa(Array.from(new Uint8Array(await (await entrada.getFile()).arrayBuffer()), byte => String.fromCharCode(byte)).join(''));
    }
    throw new Error('Cópia ausente após redefinição');
  })()`,
  );
  assert.equal(conteudoAposRedefinir, conteudo, 'Redefinição alterou os bytes da cópia antiga');
  console.log(
    'Pasta vinculada, criptografia, desbloqueio, deduplicação, revogação, desvinculação e redefinição com arquivos intactos aprovados (seletor simulado/handle OPFS real).',
  );

  // Restauração real de arquivo baixado, sem modificar os dados da origem fora da UI.
  const navegar = (rotulo) =>
    avaliar(
      segundo,
      `Array.from(document.querySelectorAll('nav a')).find(a => a.getAttribute('aria-label') === ${JSON.stringify(rotulo)}).click()`,
    );
  await navegar('Planejamento');
  await esperar(segundo, pronto, 'Planejamento não abriu antes de restaurar');
  await avaliar(segundo, abrirMetas);
  await avaliar(
    segundo,
    "(() => { const campo = document.querySelector('#metaEconomiaPorcentagem'); campo.value = '58'; campo.dispatchEvent(new Event('input', { bubbles: true })); campo.dispatchEvent(new Event('change', { bubbles: true })); return true; })()",
  );
  await esperar(
    segundo,
    "document.querySelector('app-planejamento-page')?.innerText.includes('58%')",
    'Mudança anterior à restauração não gravada',
  );
  // Cria uma conquista fictícia exclusivamente pela interface, depois do backup.
  for (const [id, valor] of [
    ['objetivoFinanceiro', '10000'],
    ['dinheiroGuardadoAtual', '10000'],
  ]) {
    await avaliar(
      segundo,
      `(() => { const campo = document.querySelector('app-planejamento-page input#${id}'); if (!(campo instanceof HTMLInputElement)) throw new Error('Campo monetário ausente: ${id}'); campo.value = '${valor}'; campo.dispatchEvent(new Event('input', { bubbles: true })); })()`,
    );
    await esperar(
      segundo,
      "document.querySelector('.cash-gravacao')?.getAttribute('data-estado') === 'salvo'",
      'Planejamento não confirmou gravação',
    );
  }
  await esperar(
    segundo,
    "document.querySelector('app-planejamento-page progress')?.value === 100",
    'Objetivo fictício não foi gravado integralmente',
  );
  await avaliar(segundo, fecharMetas);
  const abrirCentral = async () => {
    await avaliar(segundo, "document.querySelector('.cash-notificacoes-abrir').click()");
    await esperar(segundo, "document.querySelector('.cash-central').open", 'Central indisponível');
  };
  const fecharCentral = () =>
    avaliar(
      segundo,
      "document.querySelector('.cash-central .cash-busca-cabecalho button').click()",
    );
  const conquista =
    "Array.from(document.querySelectorAll('.cash-central article')).find(a => a.textContent.includes('Você alcançou seu objetivo!'))";
  await abrirCentral();
  await esperar(
    segundo,
    conquista + "?.textContent.includes('Nova · Situação ativa')",
    'Conquista não apareceu',
  );
  await esperar(
    segundo,
    "JSON.parse(localStorage.getItem('csharp-cash-notificacoes-v2') || '[]').some(r => r.categoria === 'planejamento' && r.ativa)",
    'Metadados da conquista não foram gravados',
  );
  assert.ok(
    await avaliar(
      segundo,
      `(async () => {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('objetivo-alcancado'));
    const chave = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    return JSON.parse(localStorage.getItem('csharp-cash-notificacoes-v2') || '[]').some(r => r.chave === chave && r.categoria === 'planejamento') && localStorage.getItem('csharp-cash-notificacoes-v1') === null;
  })()`,
    ),
    'Metadados do objetivo devem usar uma chave independente do valor',
  );
  await avaliar(segundo, conquista + ".querySelectorAll('button')[1].click()");
  await esperar(
    segundo,
    conquista + "?.textContent.includes('Lida · Situação ativa')",
    'Leitura alterou a condição ou não foi registrada',
  );
  await fecharCentral();
  await recarregar(segundo);
  await esperar(segundo, pronto, 'Planejamento não reabriu');
  await abrirCentral();
  await esperar(
    segundo,
    conquista + "?.textContent.includes('Lida · Situação ativa')",
    'Leitura não persistiu após reload',
  );
  await fecharCentral();
  await navegar('Configurações');
  await esperar(
    segundo,
    "!!document.querySelector('#arquivo-restauracao')",
    'Restauração indisponível',
  );
  await avaliar(
    segundo,
    'document.querySelector(\'.cash-configuracoes-abas a[href$="#restaurar-dados"]\').click()',
  );
  await esperar(
    segundo,
    `location.pathname === ${JSON.stringify(base + 'configuracoes')} && location.hash === '#restaurar-dados' && !!document.querySelector('#arquivo-restauracao')`,
    'Atalho de restauração saiu de Configurações',
  );
  const selecionarArquivo = async (caminho, senha = senhaTeste) => {
    const documento = await segundo('DOM.getDocument', { depth: 0 });
    const campo = await segundo('DOM.querySelector', {
      nodeId: documento.root.nodeId,
      selector: '#arquivo-restauracao',
    });
    assert.ok(campo.nodeId, 'Campo de restauração ausente');
    await segundo('DOM.setFileInputFiles', { nodeId: campo.nodeId, files: [caminho] });
    if (caminho.endsWith('.cashbackup')) {
      await esperar(
        segundo,
        "!!document.querySelector('#senha-restauracao')",
        'Senha de restauração indisponível',
      );
      await preencherSenha('senha-restauracao', senha);
    }
    await esperar(
      segundo,
      "!!document.querySelector('#restaurar-dados input[type=checkbox]')",
      'Confirmação ausente',
    );
    await avaliar(
      segundo,
      "(() => { const campo = document.querySelector('#restaurar-dados input[type=checkbox]'); if (!campo.checked) campo.click(); })()",
    );
    await esperar(
      segundo,
      "Array.from(document.querySelectorAll('app-configuracoes-page button')).some(b => b.textContent.trim() === 'Restaurar backup' && !b.disabled)",
      'Botão restaurar indisponível',
    );
    await avaliar(
      segundo,
      "Array.from(document.querySelectorAll('app-configuracoes-page button')).find(b => b.textContent.trim() === 'Restaurar backup').click()",
    );
  };
  const invalido = resolve(downloads, 'invalido.db');
  await writeFile(invalido, Buffer.alloc(128));
  await selecionarArquivo(invalido);
  await esperar(
    segundo,
    "document.querySelector('app-configuracoes-page')?.innerText.includes('não é um banco SQLite')",
    'Arquivo inválido não rejeitado',
  );
  await abrirCentral();
  await esperar(
    segundo,
    conquista + "?.textContent.includes('Lida · Situação ativa')",
    'Restauração inválida alterou notificações',
  );
  await fecharCentral();
  await navegar('Planejamento');
  await esperar(
    segundo,
    "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '58% da renda'",
    'Restauração inválida alterou dados',
  );
  await navegar('Configurações');
  await esperar(
    segundo,
    "!!document.querySelector('.cash-configuracoes-abas')",
    'Ajustes indisponível',
  );
  await avaliar(
    segundo,
    "document.querySelector('.cash-configuracoes-abas a[href$=restaurar-dados]').click()",
  );
  await esperar(
    segundo,
    "document.querySelector('#arquivo-restauracao')?.checkVisibility()",
    'Restauração indisponível',
  );
  await selecionarArquivo(resolve(downloads, nomeEsperado), 'senha ficticia errada');
  await esperar(
    segundo,
    "document.querySelector('app-configuracoes-page')?.innerText.includes('Senha incorreta ou backup danificado')",
    'Senha incorreta não rejeitada',
  );
  await preencherSenha('senha-restauracao');
  await avaliar(
    segundo,
    "Array.from(document.querySelectorAll('#restaurar-dados button')).find(b => b.textContent.trim() === 'Restaurar backup').click()",
  );
  await esperar(
    segundo,
    "document.querySelector('app-configuracoes-page')?.innerText.includes('Banco restaurado. Cópia de segurança:')",
    'Restauração não confirmada',
  );
  await esperar(
    segundo,
    "!JSON.parse(localStorage.getItem('csharp-cash-notificacoes-v2') || '[]').some(r => r.categoria === 'planejamento')",
    'Metadados da base anterior sobreviveram à restauração',
  );
  await abrirCentral();
  await esperar(segundo, '!(' + conquista + ')', 'Conquista da base anterior permaneceu visível');
  await fecharCentral();
  await avaliar(
    segundo,
    "Array.from(document.querySelectorAll('app-copias-seguranca button')).find(b => b.textContent.trim() === 'Consultar cópias').click()",
  );
  await esperar(
    segundo,
    "document.querySelector('app-copias-seguranca')?.innerText.includes('seguranca-')",
    'Cópia anterior indisponível',
  );
  await avaliar(
    segundo,
    "Array.from(document.querySelectorAll('app-copias-seguranca button')).find(b => b.textContent.trim() === 'Preparar download').click()",
  );
  await esperar(
    segundo,
    "!!document.getElementById('senha-copia-local')",
    'Exportação não abriu jornada',
  );
  await preencherSenha('senha-copia-local');
  await clicarJornada('Continuar');
  await esperar(
    segundo,
    "!!document.getElementById('confirmar-senha-copia-local')",
    'Confirmação da cópia indisponível',
  );
  await preencherSenha('confirmar-senha-copia-local');
  await avaliar(segundo, dialogoSenha + ".querySelector('input[type=checkbox]').click()");
  await clicarJornada('Gerar cópia criptografada');
  await esperar(
    segundo,
    "document.querySelector('app-copias-seguranca a[download]')?.download.endsWith('.cashbackup')",
    'Download da cópia criptografada indisponível',
  );
  await clicarJornada('Concluir');
  await esperar(segundo, '!' + dialogoSenha, 'Exportação não encerrou');
  await navegar('Planejamento');
  await esperar(
    segundo,
    "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '42% da renda'",
    'Signals não reidratados',
  );
  await recarregar(segundo);
  await esperar(
    segundo,
    "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '42% da renda'",
    'Restauração não persistiu após reload',
  );
  assert.ok(
    await avaliar(
      segundo,
      "!JSON.parse(localStorage.getItem('csharp-cash-notificacoes-v2') || '[]').some(r => r.categoria === 'planejamento')",
    ),
    'Notificações antigas reapareceram após reload',
  );
  console.log(
    'Notificações: leitura persistente, restauração inválida preserva leitura e restauração válida isola metadados.',
  );
  console.log(
    'Restauração inválida preservou dados; arquivo válido recuperou estado e cópia anterior, inclusive após reload.',
  );
  // Verifica renderização dos gráficos deferidos, ainda sem acesso à rede.
  await navegar('Dashboard');
  await esperar(segundo, "!!document.querySelector('app-dashboard-page')", 'Dashboard não abriu');
  await esperar(
    segundo,
    "document.querySelector('[data-dashboard-modo=lista]').getAttribute('aria-pressed') === 'true' && !!document.querySelector('.cash-recentes') && !document.querySelector('.cash-dashboard-analise')",
    'Início não abriu nas movimentações',
  );
  const resumoAntesDaTroca = await avaliar(
    segundo,
    "document.querySelector('[data-indicador=despesas]').textContent.trim()",
  );
  await avaliar(segundo, "document.querySelector('[data-dashboard-modo=analise]').click()");
  await esperar(
    segundo,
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
    await selecionarAnalise(segundo, grupo, pagina);
    await esperar(
      segundo,
      `(() => {
        const elemento = document.querySelector(${JSON.stringify(seletor)});
        if (!elemento) return false;
        const svg = elemento.querySelector('.apexcharts-svg');
        const resumo = elemento.querySelector('.cash-donut-unica');
        if (['evolucao', 'saldo', 'frequencia'].includes(${JSON.stringify(pagina)})) return !!svg;
        if (${JSON.stringify(pagina)} === 'categorias') return !!svg || !!resumo;
        return elemento.checkVisibility();
      })()`,
      'Análise não renderizou offline: ' + pagina,
    );
    assert.equal(
      await avaliar(segundo, "document.querySelectorAll('[data-analise-ativa]').length"),
      1,
      'Mais de uma página de análise foi montada',
    );
    assert.equal(
      await avaliar(segundo, "document.querySelectorAll('app-grafico-apex [role=alert]').length"),
      0,
    );
  }
  await selecionarAnalise(segundo, 'gastos', 'categorias');
  const ranking = "document.querySelector('[data-analise-ranking]')";
  if (await avaliar(segundo, '!!' + ranking)) {
    await avaliar(segundo, ranking + '.focus(); ' + ranking + '.click()');
    await esperar(
      segundo,
      "!!document.querySelector('app-top-categorias-apex .apexcharts-svg')",
      'Ranking de categorias não renderizou offline',
    );
    await avaliar(
      segundo,
      "document.querySelector('app-top-categorias-apex').closest('dialog').querySelector('.cash-dialogo-fechar').click()",
    );
    await esperar(
      segundo,
      "!document.querySelector('app-top-categorias-apex') && document.activeElement === " + ranking,
      'Ranking não restaurou o foco',
    );
  } else {
    assert.ok(
      await avaliar(
        segundo,
        "!!document.querySelector('app-grafico-donut-apex .cash-donut-unica')",
      ),
      'Distribuição de uma categoria não foi simplificada',
    );
  }
  assert.equal(
    await avaliar(
      segundo,
      "document.querySelector('[data-indicador=despesas]').textContent.trim()",
    ),
    resumoAntesDaTroca,
  );
  await avaliar(segundo, "document.querySelector('[data-dashboard-modo=lista]').click()");
  await esperar(
    segundo,
    "!!document.querySelector('.cash-recentes') && !document.querySelector('.cash-dashboard-analise')",
    'Movimentações não substituíram a análise',
  );
  console.log(`${graficos.length} páginas de análise verificadas offline, com uma ativa por vez.`);
  // Busca global: teclado, sinônimos, foco e navegação offline.
  await segundo('Page.bringToFront');
  await avaliar(segundo, "document.querySelector('.cash-marca-link').focus()");
  await avaliar(
    segundo,
    "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }))",
  );
  await esperar(
    segundo,
    "document.querySelector('#cash-busca').matches(':popover-open') && !document.querySelector(':modal') && document.activeElement.id === 'cash-busca-campo'",
    'Busca global não abriu com foco',
  );
  const selecaoInicial = await avaliar(
    segundo,
    "document.activeElement.getAttribute('aria-activedescendant')",
  );
  await avaliar(
    segundo,
    "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))",
  );
  assert.notEqual(
    await avaliar(segundo, "document.activeElement.getAttribute('aria-activedescendant')"),
    selecaoInicial,
  );
  await avaliar(
    segundo,
    `(() => { const campo = document.querySelector('#cash-busca-campo');
    campo.value = 'sem resultado xyz';
    campo.dispatchEvent(new Event('input', { bubbles: true })); })()`,
  );
  await esperar(
    segundo,
    "!!document.querySelector('#cash-busca [role=status]')",
    'Busca vazia sem mensagem',
  );
  await avaliar(
    segundo,
    "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))",
  );
  assert.equal(
    await avaliar(segundo, "document.querySelector('#cash-busca').matches(':popover-open')"),
    true,
  );
  await segundo('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  });
  await segundo('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  });
  await esperar(
    segundo,
    "document.activeElement.matches('.cash-marca-link') && !document.querySelector('#cash-busca').matches(':popover-open')",
    'Busca não restaurou foco',
  );
  await avaliar(
    segundo,
    "document.querySelector('.cash-busca-abrir').focus(); document.querySelector('.cash-busca-abrir').click()",
  );
  await esperar(
    segundo,
    "document.activeElement.id === 'cash-busca-campo'",
    'Lupa não focou a busca',
  );
  const pontoMarca = await avaliar(
    segundo,
    `(() => {
    const r = document.querySelector('.cash-marca-link').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`,
  );
  for (const type of ['mousePressed', 'mouseReleased']) {
    await segundo('Input.dispatchMouseEvent', {
      type,
      ...pontoMarca,
      button: 'left',
      clickCount: 1,
    });
  }
  await esperar(
    segundo,
    "document.activeElement.matches('.cash-marca-link') && !document.querySelector('#cash-busca').matches(':popover-open')",
    'Clique externo não fechou a busca ou perdeu foco',
  );
  await avaliar(segundo, "document.querySelector('.cash-busca-abrir').click()");
  await esperar(
    segundo,
    "document.activeElement.id === 'cash-busca-campo'",
    'Lupa não reabriu a busca',
  );
  await avaliar(
    segundo,
    "(() => { const campo = document.querySelector('#cash-busca-campo'); campo.value = 'cartao'; campo.dispatchEvent(new Event('input', { bubbles: true })); })()",
  );
  await esperar(
    segundo,
    "document.querySelectorAll('#cash-busca [data-destino]').length === 1 && document.querySelector('#cash-busca [data-destino]').textContent.includes('Carteira')",
    'Busca sem acento não encontrou Carteira',
  );
  await avaliar(
    segundo,
    "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))",
  );
  await esperar(
    segundo,
    "!!document.querySelector('app-carteira-page') && !document.querySelector('#cash-busca').matches(':popover-open')",
    'Busca não navegou para Carteira',
  );
  await avaliar(segundo, "document.querySelector('.cash-notificacoes-abrir').focus()");
  await avaliar(segundo, 'document.activeElement.click()');
  await esperar(
    segundo,
    "document.querySelector('.cash-central').open",
    'Central não abriu offline',
  );
  await avaliar(
    segundo,
    "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true, cancelable: true }))",
  );
  assert.equal(
    await avaliar(segundo, "document.querySelector('#cash-busca').matches(':popover-open')"),
    false,
  );
  assert.equal(
    await avaliar(segundo, "document.querySelectorAll('.cash-central details').length"),
    0,
    'Central não deve expandir accordions',
  );
  await clicarFundoDialogo(segundo, "document.querySelector('.cash-central[open]')");
  await esperar(
    segundo,
    "document.activeElement.classList.contains('cash-notificacoes-abrir')",
    'Central não restaurou foco',
  );
  await avaliar(segundo, "document.querySelector('.cash-notificacoes-abrir').click()");
  await esperar(segundo, "document.querySelector('.cash-central').open", 'Central não reabriu');
  await avaliar(
    segundo,
    `document.querySelector('.cash-central a[href$="#notificacoes"]').click()`,
  );
  const preferencia = '#notificacoes input[type=checkbox]';
  const preferenciaConsulta = `document.querySelector(${JSON.stringify(preferencia)})`;
  await esperar(
    segundo,
    `location.hash === '#notificacoes' && document.querySelector('#notificacoes')?.checkVisibility() && !!${preferenciaConsulta} && !document.querySelector('.cash-central').open`,
    'Atalho não abriu preferências offline',
  );
  const preferenciaInicial = await avaliar(segundo, preferenciaConsulta + '.checked');
  await avaliar(segundo, preferenciaConsulta + '.click()');
  await esperar(
    segundo,
    preferenciaConsulta + '.checked === ' + !preferenciaInicial,
    'Preferência não alterada',
  );
  await recarregar(segundo);
  await esperar(
    segundo,
    "document.querySelector('#notificacoes')?.checkVisibility() && " +
      preferenciaConsulta +
      '?.checked === ' +
      !preferenciaInicial,
    'Preferência não persistiu',
  );
  await avaliar(segundo, preferenciaConsulta + '.click()');
  await esperar(
    segundo,
    preferenciaConsulta + '.checked === ' + preferenciaInicial,
    'Preferência original não restaurada',
  );
  await navegar('Dashboard');
  await esperar(
    segundo,
    "!!document.querySelector('app-dashboard-page')",
    'Dashboard não reabriu após busca',
  );
  console.log(
    'Busca global e central: navegação offline, preferência persistente e retorno de foco.',
  );

  const abrirGasto =
    "Array.from(document.querySelectorAll('app-dashboard-page button')).find(b => b.textContent.trim() === 'Novo gasto')";
  await segundo('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 640,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await esperar(segundo, 'innerWidth === 390', 'Viewport do Dashboard não aplicado');
  await avaliar(segundo, abrirGasto + '.focus()');
  await avaliar(segundo, abrirGasto + '.click()');
  await esperar(
    segundo,
    "!!document.querySelector('app-novo-gasto-modal dialog[open]')",
    'Modal de gasto não abriu',
  );
  await esperar(
    segundo,
    "document.activeElement?.getAttribute('formControlName') === 'descricao'",
    'Foco inicial do modal incorreto',
  );
  await esperar(
    segundo,
    "(() => { const r = document.querySelector('app-novo-gasto-modal dialog[open]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; })()",
    'Modal excedeu a tela após animação',
  );
  await avaliar(
    segundo,
    "document.querySelector('app-novo-gasto-modal dialog').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    segundo,
    "!document.querySelector('app-novo-gasto-modal dialog[open]')",
    'Escape não fechou modal',
  );
  await esperar(segundo, abrirGasto + ' === document.activeElement', 'Foco não retornou ao botão');
  await segundo('Emulation.clearDeviceMetricsOverride');
  console.log('Modal de novo gasto: viewport pequeno, foco inicial, Escape e restauração de foco.');

  // O salto de acessibilidade deve preservar a rota e mover o foco ao conteúdo.
  await avaliar(segundo, "document.querySelector('.cash-pular').focus()");
  const rotaAntesDoSalto = await avaliar(segundo, 'location.href');
  await avaliar(segundo, "document.querySelector('.cash-pular').click()");
  await esperar(
    segundo,
    "document.activeElement?.id === 'conteudo-principal'",
    'Salto para conteúdo não moveu o foco',
  );
  assert.equal(await avaliar(segundo, 'location.href'), rotaAntesDoSalto, 'Salto alterou a rota');

  // Calendário com foco restaurado e estado expandido, em largura reduzida.
  await navegar('Transações');
  await segundo('Emulation.setDeviceMetricsOverride', {
    width: 320,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await esperar(
    segundo,
    "!!document.querySelector('#abrir-transacao')",
    'Formulário de transação indisponível após navegação',
  );
  await avaliar(
    segundo,
    "(() => { if (!document.querySelector('#formulario-transacao')) document.querySelector('#abrir-transacao').click(); })()",
  );
  await esperar(
    segundo,
    "!!document.querySelector('#formulario-transacao')",
    'Formulário de transação não abriu',
  );
  const gatilhoData =
    "document.querySelector('app-transacoes-page form app-input-data button[aria-expanded]')";
  await esperar(segundo, '!!' + gatilhoData, 'Gatilho de data indisponível');
  assert.ok(
    await avaliar(
      segundo,
      `(() => {
    const data = ${gatilhoData};
    const valor = document.querySelector('input#valor-transacao');
    const categoria = document.querySelector('button#transacoes-categoria-formulario');
    const atalho = new KeyboardEvent('keydown', { key: 'v', ctrlKey: true, bubbles: true, cancelable: true });
    return document.querySelector('label[for="data-transacao-campo"]').control === data &&
      data.getAttribute('aria-label').startsWith('Data: ') &&
      document.getElementById(data.getAttribute('aria-describedby')) &&
      document.querySelector('label[for="valor-transacao"]').control === valor &&
      document.getElementById(valor.getAttribute('aria-describedby')) &&
      document.querySelector('label[for="transacoes-categoria-formulario"]').control === categoria &&
      document.getElementById(categoria.getAttribute('aria-describedby')) &&
      valor.dispatchEvent(atalho);
  })()`,
    ),
    'Rótulo, descrição ou atalho do controle financeiro indisponível',
  );
  await avaliar(segundo, gatilhoData + '.focus()');
  await avaliar(segundo, gatilhoData + '.click()');
  await esperar(
    segundo,
    gatilhoData + ".getAttribute('aria-expanded') === 'true'",
    'Calendário não anunciou abertura',
  );
  const painelData =
    "document.querySelector('app-transacoes-page form app-input-data [role=group]')";
  await esperar(segundo, '!!' + painelData, 'Painel do calendário indisponível');
  assert.ok(
    await avaliar(
      segundo,
      '(() => { const r = ' +
        painelData +
        '.getBoundingClientRect(); return r.left >= 0 && r.right <= document.documentElement.clientWidth + 1; })()',
    ),
    'Calendário aberto excedeu largura',
  );
  await avaliar(segundo, painelData + ".querySelector('button').focus()");
  await avaliar(
    segundo,
    "document.querySelector('app-transacoes-page form app-input-data dialog').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    segundo,
    gatilhoData +
      ' === document.activeElement && ' +
      gatilhoData +
      ".getAttribute('aria-expanded') === 'false'",
    'Calendário não restaurou foco',
  );
  await segundo('Emulation.clearDeviceMetricsOverride');
  console.log('Calendário: painel em 320px, estado expandido, Escape e retorno de foco.');

  await navegar('Dashboard');
  await esperar(
    segundo,
    "!!document.querySelector('[data-dashboard-modo=analise]')",
    'Modos do resumo indisponíveis',
  );
  await avaliar(segundo, "document.querySelector('[data-dashboard-modo=analise]').click()");
  await esperar(
    segundo,
    "!!document.querySelector('[data-dashboard-modo=indicadores]')",
    'Atalho de indicadores indisponível',
  );
  await avaliar(
    segundo,
    "document.querySelector('[data-dashboard-modo=indicadores]').focus(); document.querySelector('[data-dashboard-modo=indicadores]').click()",
  );
  await esperar(
    segundo,
    "new URLSearchParams(location.search).get('visao') === 'indicadores' && document.querySelector('[data-dashboard-modo=indicadores]').getAttribute('aria-current') === 'page' && !document.querySelector('.cash-dashboard-analise')",
    'Indicadores não abriram em vista separada',
  );
  await esperar(
    segundo,
    "document.querySelector('app-objetivo-economia-card')?.innerText.includes('Defina um objetivo financeiro')",
    'Estado sem objetivo incorreto',
  );
  await avaliar(segundo, "document.querySelector('[data-dashboard-modo=lista]').click()");
  await esperar(
    segundo,
    "!new URLSearchParams(location.search).has('visao') && document.querySelector('[data-dashboard-modo=lista]').getAttribute('aria-pressed') === 'true' && !!document.querySelector('.cash-dashboard-lista')",
    'Indicadores não retornaram para as movimentações',
  );

  // Simula somente o evento do navegador; não instala aplicativo no sistema.
  await navegar('Configurações');
  await esperar(
    segundo,
    "!!document.querySelector('.cash-configuracoes-abas')",
    'Ajustes indisponível',
  );
  await avaliar(
    segundo,
    "document.querySelector('.cash-configuracoes-abas a[href$=sobre]').click()",
  );
  await esperar(
    segundo,
    "document.querySelector('app-configuracoes-page')?.innerText.includes('Instalar o C#ASH')",
    'Orientação de instalação ausente',
  );
  await avaliar(
    segundo,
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
  await esperar(segundo, '!!(' + botaoInstalar + ')', 'Instalação disponível não exibida');
  await avaliar(segundo, '(' + botaoInstalar + ').click()');
  await esperar(
    segundo,
    "document.querySelector('app-configuracoes-page')?.innerText.includes('Instalação cancelada')",
    'Cancelamento de instalação não comunicado',
  );
  assert.equal(
    await avaliar(segundo, '!!(' + botaoInstalar + ')'),
    false,
    'Evento de instalação reutilizado',
  );
  await avaliar(segundo, "window.dispatchEvent(new Event('appinstalled'))");
  await esperar(
    segundo,
    "document.querySelector('app-configuracoes-page')?.innerText.includes('Aplicação instalada ou aberta em modo aplicativo')",
    'Estado de instalação não comunicado',
  );
  console.log('PWA: eventos simulados de oferta, cancelamento e confirmação.');

  // Matriz de todas as rotas no navegador real, ainda offline.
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
      segundo,
      '!!document.querySelector(' + JSON.stringify(seletor) + ')',
      'Rota indisponível: ' + rotulo,
    );
    await esperar(
      segundo,
      "(() => { const marca = document.querySelector('app-header svg.cash-marca'); return !!marca && marca.querySelector('text')?.textContent.trim() === 'C#' && !!marca.querySelector('rect') && marca.getBoundingClientRect().width > 0; })()",
      'Marca não renderizada offline: ' + rotulo,
    );
    for (const viewport of viewports) {
      const largura = viewport.width;
      await segundo('Emulation.setDeviceMetricsOverride', viewport);
      await esperar(segundo, 'innerWidth === ' + largura, 'Viewport não aplicado');
      await avaliar(
        segundo,
        'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))',
      );
      await esperar(
        segundo,
        `(() => { const graficos = document.querySelectorAll('app-grafico-apex .apexcharts-canvas'); return Array.from(graficos).every(g => g.getBoundingClientRect().width <= g.parentElement.clientWidth + 2); })()`,
        'Gráficos não ajustaram à largura: ' + rotulo + ' / ' + largura,
      );
      const medida = await avaliar(
        segundo,
        "(() => ({ viewport: document.documentElement.clientWidth, documento: document.documentElement.scrollWidth, ativo: document.querySelector('nav a[aria-current=page]')?.getAttribute('aria-label'), titulo: document.querySelector('main h1')?.textContent.trim(), logo: document.querySelector('app-header svg.cash-marca')?.getBoundingClientRect().width, alturaLogo: document.querySelector('app-header svg.cash-marca')?.getBoundingClientRect().height }))()",
      );
      assert.equal(medida.ativo, rotulo, 'Rota ativa incorreta');
      assert.ok(medida.titulo, 'Título principal ausente: ' + rotulo);
      assert.equal(
        await avaliar(segundo, "document.querySelectorAll('main app-cabecalho-pagina h1').length"),
        1,
        'Cabeçalho compartilhado ausente ou duplicado: ' + rotulo,
      );
      assert.ok(
        medida.logo >= 36 && medida.alturaLogo >= 36,
        'Marca não renderizada nas dimensões esperadas: ' + JSON.stringify(medida),
      );
      if (medida.documento > medida.viewport + 1) {
        const excedentes = await avaliar(
          segundo,
          "Array.from(document.querySelectorAll('body *')).map(e => ({ tag: e.tagName, classe: String(e.getAttribute('class') || '').slice(0, 150), direita: Math.round(e.getBoundingClientRect().right), largura: Math.round(e.getBoundingClientRect().width), larguraInterna: e.clientWidth, larguraConteudo: e.scrollWidth })).filter(e => e.largura > 0 && (e.direita > document.documentElement.clientWidth + 1 || e.larguraConteudo > e.larguraInterna + 1)).sort((a,b) => b.direita-a.direita).slice(0,15)",
        );
        console.error('Elementos excedentes: ' + JSON.stringify(excedentes));
      }
      assert.ok(
        medida.documento <= medida.viewport + 1,
        'Overflow em ' + rotulo + ' / ' + largura + 'px: ' + JSON.stringify(medida),
      );
      assert.ok(
        await avaliar(
          segundo,
          `(() => {
            const nav = document.querySelector('.cash-nav').getBoundingClientRect();
            const indicador = document.querySelector('.cash-nav-indicador');
            if (!indicador.checkVisibility()) return true;
            const caixa = indicador.getBoundingClientRect();
            return caixa.left >= nav.left - 1 && caixa.right <= nav.right + 1;
          })()`,
        ),
        'Indicador fora da navegação: ' + rotulo + ' / ' + largura,
      );
      console.log('UI_RESPONSIVA_OK: ' + rotulo + ' / ' + largura + 'px');
    }
  }
  await segundo('Emulation.clearDeviceMetricsOverride');
  console.log(
    `Matriz responsiva: ${rotas.length * viewports.length} combinações de rota e viewport aprovadas.`,
  );

  // A preferência visual não modifica dados financeiros e funciona offline.
  await navegar('Configurações');
  await esperar(
    segundo,
    "!!document.querySelector('.cash-configuracoes-abas')",
    'Ajustes indisponível',
  );
  assert.equal(
    await avaliar(segundo, "document.querySelectorAll('.cash-configuracoes-abas a').length"),
    5,
  );
  assert.equal(
    await avaliar(
      segundo,
      "!!document.querySelector('app-configuracoes-page #aparencia')?.getClientRects().length",
    ),
    false,
  );
  await avaliar(
    segundo,
    "document.querySelector('.cash-configuracoes-abas a[href$=sobre]').click()",
  );
  await esperar(
    segundo,
    "document.querySelector('#sobre')?.checkVisibility()",
    'Sobre indisponível offline',
  );
  assert.equal(
    await avaliar(segundo, "document.querySelector('#sobre [data-versao]').textContent.trim()"),
    versaoEsperada,
  );
  assert.equal(
    await avaliar(
      segundo,
      "document.querySelector('#sobre [data-build-commit]')?.getAttribute('data-build-commit') ?? null",
    ),
    buildEsperado.commit,
  );
  console.log('Identidade do build disponível offline.');
  await avaliar(
    segundo,
    "document.querySelector('.cash-perfil-abrir').focus(); document.querySelector('.cash-perfil-abrir').click()",
  );
  await esperar(
    segundo,
    "!!document.querySelector('#cash-perfil:popover-open a') && !document.querySelector(':modal')",
    'Perfil local não abriu',
  );
  assert.equal(
    await avaliar(
      segundo,
      "document.querySelector('#cash-perfil [data-build-commit]')?.getAttribute('data-build-commit') ?? null",
    ),
    buildEsperado.commit,
  );
  await segundo('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  });
  await segundo('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  });
  await esperar(
    segundo,
    "document.activeElement === document.querySelector('.cash-perfil-abrir')",
    'Perfil não devolveu foco ao cabeçalho',
  );
  await avaliar(
    segundo,
    "document.querySelector('.cash-perfil-abrir').focus(); document.querySelector('.cash-perfil-abrir').click(); document.querySelector('.cash-tema-alternar').click()",
  );
  await esperar(
    segundo,
    "document.documentElement.dataset.tema === 'claro' && getComputedStyle(document.documentElement).getPropertyValue('--fundo-aplicacao').trim() === '#f6f6f7'",
    'Tema claro não aplicado',
  );
  await recarregar(segundo);
  await esperar(
    segundo,
    "document.documentElement.dataset.tema === 'claro' && document.querySelector('.cash-tema-alternar').getAttribute('aria-label') === 'Ativar tema escuro'",
    'Tema claro não persistiu',
  );
  await avaliar(
    segundo,
    "document.querySelector('.cash-perfil-abrir').focus(); document.querySelector('.cash-perfil-abrir').click(); document.querySelector('.cash-tema-alternar').click()",
  );
  await esperar(
    segundo,
    "document.documentElement.dataset.tema === 'escuro'",
    'Tema escuro não restaurado',
  );

  // No ensaio com CASH_PWA_ANTERIOR, este sinal troca a pasta servida pelo build real.
  // Publica uma segunda versão do manifesto apenas no servidor descartável.
  // Os recursos são os mesmos, mas o hash da versão muda com appData.
  // Não modifica dist, não limpa caches e não usa dados reais.
  const manifestoOriginal = JSON.parse(await readFile(resolve(pasta, 'ngsw.json'), 'utf8'));
  estadoServidor.manifestoAtualizado = Buffer.from(
    JSON.stringify({
      ...manifestoOriginal,
      timestamp: manifestoOriginal.timestamp + 1,
      appData: { ...manifestoOriginal.appData, testeAtualizacao: 'segunda-versao' },
    }),
  );
  estadoServidor.offline = false;
  await navegar('Transações');
  await esperar(
    segundo,
    "!!document.querySelector('#abrir-transacao')",
    'Formulário de transação indisponível após navegação',
  );
  await avaliar(
    segundo,
    "(() => { if (!document.querySelector('#formulario-transacao')) document.querySelector('#abrir-transacao').click(); })()",
  );
  await esperar(
    segundo,
    "!!document.querySelector('#formulario-transacao')",
    'Formulário de transação não abriu',
  );
  const campoDescricao = "document.querySelector('#descricao-transacao')";
  await esperar(
    segundo,
    "!!document.querySelector('#formulario-transacao dialog[open], app-transacoes-page dialog[open] #descricao-transacao')",
    'Cadastro indisponível antes da atualização',
  );
  await avaliar(
    segundo,
    `(() => {
    const campo = ${campoDescricao};
    campo.value = 'Rascunho não enviado';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`,
  );
  const documentoAntes = await avaliar(segundo, 'performance.timeOrigin');
  // Protocolo do Angular SW: inicia verificação real sem expor APIs de teste na aplicação.
  await avaliar(
    segundo,
    "navigator.serviceWorker.controller.postMessage({ action: 'CHECK_FOR_UPDATES', nonce: 987654321 })",
  );
  await esperar(
    segundo,
    "document.body.innerText.includes('Nova versão disponível')",
    'Nova versão não anunciada',
  );
  assert.equal(
    await avaliar(segundo, 'performance.timeOrigin'),
    documentoAntes,
    'Atualização recarregou a página',
  );
  assert.equal(
    await avaliar(segundo, campoDescricao + '.value'),
    'Rascunho não enviado',
    'Atualização perdeu o rascunho',
  );
  assert.equal(
    await avaliar(segundo, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"),
    false,
    'Rascunho não protegeu a recarga',
  );
  // Descarte voluntário pela UI antes de recarregar a nova versão.
  await avaliar(
    segundo,
    "([...document.querySelector('#formulario-transacao').querySelectorAll('button')].find(b => b.textContent.trim() === 'Descartar')).click()",
  );
  await esperar(
    segundo,
    "!!document.querySelector('app-dialogo-confirmacao dialog[open]')",
    'Confirmação de descarte ausente',
  );
  await avaliar(
    segundo,
    "document.querySelector('app-dialogo-confirmacao dialog[open] app-botao button').click()",
  );
  await esperar(
    segundo,
    "!document.querySelector('#formulario-transacao')",
    'Descarte não concluído',
  );
  assert.equal(
    await avaliar(segundo, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"),
    true,
    'Descarte não liberou a recarga',
  );
  await recarregar(segundo);
  await esperar(
    segundo,
    "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke')",
    'Atualização perdeu transação persistida',
  );
  await esperar(
    segundo,
    "document.querySelector('app-transacoes-page')?.innerText.includes('12,34')",
    'Atualização alterou valor persistido',
  );
  await esperar(
    segundo,
    "!document.body.innerText.includes('Nova versão disponível')",
    'Aviso não desapareceu após reload',
  );
  await verificarCache(segundo, pasta);
  estadoServidor.offline = true;
  await recarregar(segundo);
  await esperar(
    segundo,
    "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke')",
    'Nova versão indisponível offline',
  );
  await navegar('Planejamento');
  await esperar(
    segundo,
    "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '42% da renda'",
    'Atualização perdeu configuração persistida',
  );
  console.log(
    'PWA_ATUALIZACAO_OK: versão anunciada sem reload, rascunho intacto, recarga voluntária e dados preservados offline.',
  );

  // Encerra o Worker da página antes de danificar o SQLite do perfil descartável.
  estadoServidor.offline = false;
  const urlManifesto = await avaliar(segundo, "document.querySelector('link[rel=manifest]').href");
  await segundo('Page.navigate', { url: urlManifesto });
  await esperar(
    segundo,
    `location.href === ${JSON.stringify(urlManifesto)} && document.readyState === 'complete'`,
    'Documento de apoio não abriu',
  );
  await avaliar(
    segundo,
    `navigator.locks.request('csharp-cash-sqlite', async () => {
    const raiz = await navigator.storage.getDirectory();
    const vfs = await raiz.getDirectoryHandle('.cash-sqlite');
    const opacos = await vfs.getDirectoryHandle('.opaque');
    for await (const entrada of opacos.values()) {
      if (entrada.kind !== 'file') continue;
      const arquivo = await entrada.getFile();
      const cabecalho = await arquivo.slice(0, 32).arrayBuffer();
      if (!new TextDecoder().decode(cabecalho).startsWith('/csharp-cash.db' + String.fromCharCode(0))) continue;
      const escritor = await entrada.createWritable({ keepExistingData: true });
      await escritor.write({ type: 'write', position: 4096, data: new Uint8Array(16) });
      await escritor.close();
      return true;
    }
    throw new Error('Banco ativo não encontrado no perfil de teste.');
  })`,
  );
  await segundo('Page.navigate', { url });
  const formularioRecuperacao =
    "Array.from(document.querySelectorAll('app-root main form')).find(form => form.textContent.includes('Recuperar backup'))";
  await esperar(
    segundo,
    `!!(${formularioRecuperacao})`,
    'Banco corrompido não ofereceu recuperação',
  );
  for (const largura of [320, 1440, 3440]) {
    await segundo('Emulation.setDeviceMetricsOverride', {
      width: largura,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    assert.ok(
      await avaliar(segundo, 'document.documentElement.scrollWidth <= innerWidth + 1'),
      'Formulário de recuperação excedeu a largura em ' + largura,
    );
  }
  const { root: raizRecuperacao } = await segundo('DOM.getDocument');
  const { nodeId: arquivoRecuperacao } = await segundo('DOM.querySelector', {
    nodeId: raizRecuperacao.nodeId,
    selector: 'app-root main form input[type=file]',
  });
  await segundo('DOM.setFileInputFiles', {
    nodeId: arquivoRecuperacao,
    files: [resolve(downloads, nomeEsperado)],
  });
  await avaliar(
    segundo,
    `(() => {
    const form = ${formularioRecuperacao};
    form.querySelector('input[type=password]').value = ${JSON.stringify(senhaTeste)};
    form.querySelector('input[type=checkbox]').click();
    form.querySelector('button[type=submit]').click();
  })()`,
  );
  await esperar(
    segundo,
    "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '42% da renda'",
    'Recuperação pelo formulário não restaurou os dados',
  );
  await recarregar(segundo);
  await esperar(
    segundo,
    "document.querySelector('#painel-objetivo [data-meta-economia]')?.innerText.trim() === '42% da renda'",
    'Banco recuperado não persistiu após recarga',
  );
  console.log('RECUPERACAO_OK: restauração cifrada na tela de falha e reabertura confirmadas.');

  console.log('SMOKE_APLICACAO_OK: gravação, abas, reload e offline em ' + base);
}
