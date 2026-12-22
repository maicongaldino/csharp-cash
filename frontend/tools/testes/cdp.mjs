import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as aguardar } from 'node:timers/promises';

export async function conectar(alvo, sockets, registrar) {
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  sockets.push(ws);
  await new Promise((resolver, rejeitar) => {
    const timer = setTimeout(() => rejeitar(new Error('Timeout ao conectar CDP')), 10000);
    ws.addEventListener(
      'open',
      () => {
        clearTimeout(timer);
        resolver();
      },
      { once: true },
    );
    ws.addEventListener(
      'error',
      () => {
        clearTimeout(timer);
        rejeitar(new Error('Falha CDP'));
      },
      { once: true },
    );
  });
  ws.addEventListener('message', (evento) => {
    const { method, params } = JSON.parse(evento.data);
    if (method === 'Runtime.exceptionThrown') {
      const detalhes = params.exceptionDetails;
      registrar('JavaScript: ' + (detalhes.exception?.description ?? detalhes.text));
    }
    if (method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(params.type)) {
      registrar(
        'Console: ' + params.args.map((arg) => arg.description ?? arg.value ?? arg.type).join(' '),
      );
    }
    if (method === 'Network.loadingFailed') {
      registrar('Rede: ' + params.requestId + ' ' + params.errorText);
    }
    if (method === 'Network.responseReceived' && params.response.status >= 400) {
      registrar('HTTP ' + params.response.status + ': ' + params.response.url);
    }
  });
  let id = 0;
  const comando = (method, params = {}, timeoutMs = 10000) =>
    new Promise((resolver, rejeitar) => {
      const atual = ++id;
      const timer = setTimeout(() => {
        ws.removeEventListener('message', receber);
        rejeitar(new Error('Timeout CDP: ' + method));
      }, timeoutMs);
      function receber(evento) {
        const resposta = JSON.parse(evento.data);
        if (resposta.id !== atual) return;
        clearTimeout(timer);
        ws.removeEventListener('message', receber);
        if (resposta.error) rejeitar(new Error(JSON.stringify(resposta.error)));
        else resolver(resposta.result);
      }
      ws.addEventListener('message', receber);
      ws.send(JSON.stringify({ id: atual, method, params }));
    });
  await comando('Runtime.enable');
  await comando('Network.enable');
  return comando;
}

// O teste usa um script inofensivo e uma URL data: local, sem enviar dados à rede.
export async function verificarCsp(comando) {
  const resultado = await avaliar(
    comando,
    `(async () => {
    const script = document.createElement('script');
    script.textContent = 'document.documentElement.dataset.cashCspTeste = "executado"';
    document.head.append(script);
    script.remove();
    const bloqueouScript = !document.documentElement.dataset.cashCspTeste;
    delete document.documentElement.dataset.cashCspTeste;
    let bloqueouConexao = false;
    try { await fetch('data:text/plain,cash-csp-teste'); } catch { bloqueouConexao = true; }
    return { bloqueouScript, bloqueouConexao };
  })()`,
  );
  assert.deepEqual(
    resultado,
    { bloqueouScript: true, bloqueouConexao: true },
    'CSP não bloqueou script inline ou conexão não autorizada',
  );
}

export async function avaliar(comando, expression, timeoutMs) {
  const resposta = await comando(
    'Runtime.evaluate',
    { expression, returnByValue: true, awaitPromise: true },
    timeoutMs,
  );
  if (resposta.exceptionDetails) {
    const detalhes = resposta.exceptionDetails;
    throw new Error(detalhes.exception?.description ?? detalhes.text);
  }
  return resposta.result.value;
}

// Usar o ponteiro real: click() sintético não representa um clique no backdrop.
export async function clicarFundoDialogo(comando, expressao, toque = false) {
  await aguardarLayoutEstavel(comando, 'dialogo antes do clique externo');
  const ponto = await avaliar(
    comando,
    `(() => {
    const caixa = (${expressao}).getBoundingClientRect();
    return [{ x: 4, y: 4 }, { x: innerWidth - 4, y: 4 }, { x: 4, y: innerHeight - 4 }, { x: innerWidth - 4, y: innerHeight - 4 }]
      .find(({ x, y }) => x < caixa.left || x >= caixa.right || y < caixa.top || y >= caixa.bottom);
  })()`,
  );
  assert.ok(ponto, 'Diálogo sem área externa para fechamento');
  if (toque) {
    await comando('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [ponto] });
    await comando('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await comando('Input.dispatchMouseEvent', { type, ...ponto, button: 'left', clickCount: 1 });
    }
  }
}

export async function esperar(comando, expressao, descricao) {
  const limite = Date.now() + 90000;
  let ultimoErro;
  while (Date.now() < limite) {
    try {
      if (await (typeof expressao === 'function' ? expressao() : avaliar(comando, expressao)))
        return;
    } catch (erro) {
      ultimoErro = erro;
    }
    await aguardar(250);
  }
  let tela = '';
  try {
    tela = await avaliar(
      comando,
      'JSON.stringify({ url: location.href, estado: document.readyState, controlador: navigator.serviceWorker?.controller?.scriptURL, tela: document.body?.innerText?.slice(0, 1200) })',
    );
  } catch {}
  throw new Error(descricao + ': ' + tela + (ultimoErro ? ' / ' + ultimoErro.message : ''));
}

/** Ativa uma análise pelos mesmos controles expostos ao usuário. */
export async function selecionarAnalise(comando, grupo, pagina) {
  const grupoSeletor = `document.querySelector('[data-analise-grupo="${grupo}"]')`;
  const paginaSeletor = `document.querySelector('[data-analise-pagina="${pagina}"]')`;
  await esperar(comando, grupoSeletor + '?.checkVisibility()', 'Grupo indisponível: ' + grupo);
  await avaliar(
    comando,
    `${grupoSeletor}.scrollIntoView({ block: 'center', behavior: 'instant' }); ${grupoSeletor}.focus({ preventScroll: true }); ${grupoSeletor}.click()`,
  );
  await esperar(comando, paginaSeletor + '?.checkVisibility()', 'Página indisponível: ' + pagina);
  await avaliar(comando, paginaSeletor + '.click()');
  await esperar(
    comando,
    `document.querySelector('[data-analise-ativa]')?.getAttribute('data-analise-ativa') === ${JSON.stringify(pagina)} && ${paginaSeletor}?.getAttribute('aria-pressed') === 'true'`,
    'Análise não foi ativada: ' + pagina,
  );
}

// Aguardar estabilidade de renderização, não o sucesso das asserções de layout.
export async function aguardarLayoutEstavel(comando, descricao, espera = 5000) {
  await avaliar(
    comando,
    '(' +
      (async (contexto) => {
        const [nome, limite] = contexto;
        const inicio = performance.now();
        let ultima = '';
        let estavelDesde = inicio;
        let estado;
        while (performance.now() - inicio < limite) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const graficos = [...document.querySelectorAll('app-grafico-apex')].filter((g) =>
            g.checkVisibility(),
          );
          const tamanhosGraficos = graficos.map((g) => {
            const canvas = g.querySelector('.apexcharts-canvas');
            return canvas
              ? [canvas.getBoundingClientRect().width, canvas.parentElement.clientWidth]
              : [0, 0];
          });
          const prontos = tamanhosGraficos.every(
            ([canvas, pai]) => canvas > 0 && canvas <= pai + 2,
          );
          const animando = document
            .getAnimations()
            .some(
              (a) =>
                (a.pending || a.playState === 'running') &&
                Number.isFinite(a.effect?.getComputedTiming().endTime),
            );
          const elementos = [
            ...document.querySelectorAll(
              'header.cash-header, main, main > *, main section, footer.cash-rodape, .apexcharts-canvas',
            ),
          ];
          const assinatura = JSON.stringify([
            document.documentElement.clientWidth,
            document.documentElement.scrollWidth,
            document.documentElement.scrollHeight,
            ...elementos.map((e) => {
              const r = e.getBoundingClientRect();
              return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10));
            }),
          ]);
          const agora = performance.now();
          estado = {
            tamanhosGraficos,
            animando,
            fontes: document.fonts.status,
            viewport: innerWidth,
          };
          if (assinatura !== ultima || animando || !prontos || document.fonts.status !== 'loaded') {
            ultima = assinatura;
            estavelDesde = agora;
          } else if (agora - estavelDesde >= (graficos.length ? 350 : 100)) {
            return true;
          }
        }
        throw new Error('Renderização não estabilizou: ' + nome + ' ' + JSON.stringify(estado));
      }).toString() +
      ')(' +
      JSON.stringify([descricao, espera]) +
      ')',
    espera + 5000,
  );
}

export async function recarregar(comando) {
  const anterior = await avaliar(comando, 'performance.timeOrigin');
  await comando('Page.reload');
  await esperar(comando, 'performance.timeOrigin !== ' + anterior, 'Documento não foi recarregado');
}

export async function verificarCache(comando, pasta) {
  const manifesto = JSON.parse(await readFile(resolve(pasta, 'ngsw.json'), 'utf8'));
  const urls = [
    ...new Set(
      manifesto.assetGroups
        .filter((grupo) => grupo.installMode === 'prefetch')
        .flatMap((grupo) => grupo.urls),
    ),
  ];
  if (urls.some((url) => /\.wasm$/i.test(url) || url.startsWith('/assets/sqlite/'))) {
    throw new Error('Recurso SQLite/WASM legado encontrado no prefetch da PWA.');
  }
  const faltantes =
    'Promise.all(' +
    JSON.stringify(urls) +
    '.map(async url => (await caches.match(new URL(url, location.origin))) ? null : url)).then(itens => itens.filter(Boolean))';
  await esperar(
    comando,
    faltantes + '.then(itens => itens.length === 0)',
    'Prefetch da PWA incompleto',
  );
  const vazamentoCache = await avaliar(
    comando,
    `(async () => {
      const nomes = await caches.keys();
      const encontrados = [];
      for (const nome of nomes) {
        const cache = await caches.open(nome);
        for (const req of await cache.keys()) {
          const path = new URL(req.url).pathname;
          if (path.startsWith('/api/') || path.startsWith('/auth/') || path.endsWith('.wasm')) {
            encontrados.push(path);
          }
        }
      }
      return encontrados;
    })()`,
  );
  assert.deepEqual(vazamentoCache, [], 'Cache da PWA contém rota autenticada ou WASM legado');
  console.log('Cache da PWA confirmado: ' + urls.length + ' arquivos (sem WASM nem rotas /api).');
}
