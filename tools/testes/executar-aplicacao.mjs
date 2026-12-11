import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, mkdir, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, extname, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { resolverNavegador } from './navegador.mjs';
import { criarAuditoriaAcessibilidade } from './auditar-acessibilidade.mjs';
import { DatabaseSync } from 'node:sqlite';
import { createDecipheriv, pbkdf2Sync } from 'node:crypto';
import assert from 'node:assert/strict';
import { criarBancoDemonstracao } from './dados-demonstracao.mjs';
import { lerOpcoesBenchmark, medirHistorico } from './benchmark-historico.mjs';
import { HEADERS_SEGURANCA } from '../publicacao/headers-seguranca.mjs';
import {
  capturasRelease,
  validarCapturaRelease,
  validarCapturasRelease,
} from '../publicacao/capturas-release.mjs';
import { setTimeout as aguardar } from 'node:timers/promises';

const versaoEsperada = 'v' + JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8')).version;
const benchmarkHistorico = lerOpcoesBenchmark(process.argv.slice(2));
const demonstracao = process.argv.includes('--demonstracao');
const gerarCapturas = demonstracao && !process.argv.includes('--sem-capturas');
const auditarAxe = process.argv.includes('--axe');
const pastaCapturasRelease = process.env.CASH_CAPTURAS_RELEASE;
if (pastaCapturasRelease && (!gerarCapturas || benchmarkHistorico)) {
  throw new Error('Capturas da release exigem o modo demonstração com imagens.');
}
if (auditarAxe && !demonstracao) throw new Error('Use --demonstracao --axe com dados fictícios.');
const auditoria = auditarAxe ? await criarAuditoriaAcessibilidade() : null;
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
const base = '/';
const pasta = resolve('dist/csharp-cash');
const buildEsperado = JSON.parse(await readFile(resolve(pasta, 'metadados-build.json'), 'utf8'));
if (process.env.GITHUB_ACTIONS === 'true') {
  const commit = pastaCapturasRelease ? process.env.CASH_COMMIT_BUILD : process.env.GITHUB_SHA;
  const execucao = pastaCapturasRelease ? process.env.CASH_EXECUCAO_BUILD : process.env.GITHUB_RUN_ID;
  assert.equal(buildEsperado.commit, commit, 'SHA do build incorreto');
  assert.equal(buildEsperado.execucao, execucao, 'Execução do build incorreta');
  assert.match(buildEsperado.tentativa, /^[1-9]\d*$/);
  assert.ok(Number.isFinite(Date.parse(buildEsperado.compiladoEm)), 'Data do build inválida');
}
const perfil = await mkdtemp(resolve(tmpdir(), 'cash-app-'));
const tipos = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
let offline = false;
let manifestoAtualizado;
const servidor = createServer(async (req, res) => {
  if (offline) {
    res.destroy();
    return;
  }
  try {
    const caminho = new URL(req.url, 'http://localhost').pathname;
    if (!caminho.startsWith(base)) {
      res.writeHead(404).end();
      return;
    }
    const arquivo = resolve(pasta, caminho.slice(base.length));
    if (arquivo !== pasta && !arquivo.startsWith(pasta + sep)) {
      res.writeHead(403).end();
      return;
    }
    const destino = extname(arquivo) ? arquivo : resolve(pasta, 'index.html');
    const bytes = destino === resolve(pasta, 'ngsw.json') && manifestoAtualizado
      ? manifestoAtualizado
      : await readFile(destino);
    res.writeHead(200, { ...HEADERS_SEGURANCA, 'Content-Type': tipos[extname(destino)] ?? 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});

let navegador;
const sockets = [];
const diagnosticos = [];
function registrar(mensagem) {
  diagnosticos.push(mensagem);
  if (diagnosticos.length > 80) diagnosticos.shift();
}
async function conectar(alvo) {
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  sockets.push(ws);
  await new Promise((resolver, rejeitar) => {
    const timer = setTimeout(() => rejeitar(new Error('Timeout ao conectar CDP')), 10000);
    ws.addEventListener('open', () => { clearTimeout(timer); resolver(); }, { once: true });
    ws.addEventListener('error', () => { clearTimeout(timer); rejeitar(new Error('Falha CDP')); }, { once: true });
  });
  ws.addEventListener('message', (evento) => {
    const { method, params } = JSON.parse(evento.data);
    if (method === 'Runtime.exceptionThrown') {
      const detalhes = params.exceptionDetails;
      registrar('JavaScript: ' + (detalhes.exception?.description ?? detalhes.text));
    }
    if (method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(params.type)) {
      registrar('Console: ' + params.args.map((arg) => arg.description ?? arg.value ?? arg.type).join(' '));
    }
    if (method === 'Network.loadingFailed') {
      registrar('Rede: ' + params.requestId + ' ' + params.errorText);
    }
    if (method === 'Network.responseReceived' && params.response.status >= 400) {
      registrar('HTTP ' + params.response.status + ': ' + params.response.url);
    }
  });
  let id = 0;
  const comando = (method, params = {}, timeoutMs = 10000) => new Promise((resolver, rejeitar) => {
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
async function verificarCsp(comando) {
  const resultado = await avaliar(comando, `(async () => {
    const script = document.createElement('script');
    script.textContent = 'document.documentElement.dataset.cashCspTeste = "executado"';
    document.head.append(script);
    script.remove();
    const bloqueouScript = !document.documentElement.dataset.cashCspTeste;
    delete document.documentElement.dataset.cashCspTeste;
    let bloqueouConexao = false;
    try { await fetch('data:text/plain,cash-csp-teste'); } catch { bloqueouConexao = true; }
    return { bloqueouScript, bloqueouConexao };
  })()`);
  assert.deepEqual(resultado, { bloqueouScript: true, bloqueouConexao: true }, 'CSP não bloqueou script inline ou conexão não autorizada');
}

async function avaliar(comando, expression, timeoutMs) {
  const resposta = await comando('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeoutMs);
  if (resposta.exceptionDetails) {
    const detalhes = resposta.exceptionDetails;
    throw new Error(detalhes.exception?.description ?? detalhes.text);
  }
  return resposta.result.value;
}

// Usar o ponteiro real: click() sintético não representa um clique no backdrop.
async function clicarFundoDialogo(comando, expressao, toque = false) {
  await aguardarLayoutEstavel(comando, 'dialogo antes do clique externo');
  const ponto = await avaliar(comando, `(() => {
    const caixa = (${expressao}).getBoundingClientRect();
    return [{ x: 4, y: 4 }, { x: innerWidth - 4, y: 4 }, { x: 4, y: innerHeight - 4 }, { x: innerWidth - 4, y: innerHeight - 4 }]
      .find(({ x, y }) => x < caixa.left || x >= caixa.right || y < caixa.top || y >= caixa.bottom);
  })()`);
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

async function esperar(comando, expressao, descricao) {
  const limite = Date.now() + 90000;
  let ultimoErro;
  while (Date.now() < limite) {
    try {
      if (await avaliar(comando, expressao)) return;
    } catch (erro) {
      ultimoErro = erro;
    }
    await aguardar(250);
  }
  let tela = '';
  try {
    tela = await avaliar(comando, "JSON.stringify({ url: location.href, estado: document.readyState, controlador: navigator.serviceWorker?.controller?.scriptURL, tela: document.body?.innerText?.slice(0, 1200) })");
  } catch {}
  throw new Error(descricao + ': ' + tela + (ultimoErro ? ' / ' + ultimoErro.message : ''));
}

// Aguardar estabilidade de renderização, não o sucesso das asserções de layout.
async function aguardarLayoutEstavel(comando, descricao, espera = 5000) {
  await avaliar(comando, '(' + (async (contexto) => {
    const [nome, limite] = contexto;
    const inicio = performance.now();
    let ultima = '';
    let estavelDesde = inicio;
    let estado;
    while (performance.now() - inicio < limite) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const graficos = [...document.querySelectorAll('app-grafico-apex')].filter(g => g.checkVisibility());
      const tamanhosGraficos = graficos.map(g => {
        const canvas = g.querySelector('.apexcharts-canvas');
        return canvas ? [canvas.getBoundingClientRect().width, canvas.parentElement.clientWidth] : [0, 0];
      });
      const prontos = tamanhosGraficos.every(([canvas, pai]) => canvas > 0 && canvas <= pai + 2);
      const animando = document.getAnimations().some(a =>
        (a.pending || a.playState === 'running') && Number.isFinite(a.effect?.getComputedTiming().endTime));
      const elementos = [...document.querySelectorAll('header.cash-header, main, main > *, main section, footer.cash-rodape, .apexcharts-canvas')];
      const assinatura = JSON.stringify([
        document.documentElement.clientWidth, document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
        ...elementos.map(e => {
          const r = e.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height].map(n => Math.round(n * 10));
        }),
      ]);
      const agora = performance.now();
      estado = { tamanhosGraficos, animando, fontes: document.fonts.status, viewport: innerWidth };
      if (assinatura !== ultima || animando || !prontos || document.fonts.status !== 'loaded') {
        ultima = assinatura;
        estavelDesde = agora;
      } else if (agora - estavelDesde >= (graficos.length ? 350 : 100)) {
        return true;
      }
    }
    throw new Error('Renderização não estabilizou: ' + nome + ' ' + JSON.stringify(estado));
  }).toString() + ')(' + JSON.stringify([descricao, espera]) + ')', espera + 5000);
}

async function recarregar(comando) {
  const anterior = await avaliar(comando, 'performance.timeOrigin');
  await comando('Page.reload');
  await esperar(comando, 'performance.timeOrigin !== ' + anterior, 'Documento não foi recarregado');
}

async function verificarCache(comando) {
  const manifesto = JSON.parse(await readFile(resolve(pasta, 'ngsw.json'), 'utf8'));
  const urls = [...new Set(manifesto.assetGroups
    .filter((grupo) => grupo.installMode === 'prefetch')
    .flatMap((grupo) => grupo.urls))];
  if (!urls.some((url) => url.endsWith('.wasm'))) throw new Error('WASM ausente do prefetch.');
  const faltantes = 'Promise.all(' + JSON.stringify(urls) + '.map(async url => (await caches.match(new URL(url, location.origin))) ? null : url)).then(itens => itens.filter(Boolean))';
  await esperar(comando, faltantes + '.then(itens => itens.length === 0)', 'Prefetch da PWA incompleto');
  console.log('Cache da PWA confirmado: ' + urls.length + ' arquivos.');

}

try {
  await new Promise((resolver, rejeitar) => {
    servidor.once('error', rejeitar);
    servidor.listen(0, '127.0.0.1', resolver);
  });
  const origem = 'http://127.0.0.1:' + servidor.address().port;
  const url = origem + base + 'planejamento';
  const executavel = resolverNavegador();
  console.log('Navegador de teste: ' + executavel);
  let erroNavegador;
  navegador = spawn(executavel, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + perfil, '--remote-debugging-port=0', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'inherit'] });
  navegador.once('error', (erro) => { erroNavegador = erro; });
  let porta;
  const limite = Date.now() + 90000;
  while (!porta && Date.now() < limite) {
    if (erroNavegador) throw new Error('Falha ao iniciar navegador: ' + erroNavegador.message, { cause: erroNavegador });
    if (navegador.exitCode !== null || navegador.signalCode !== null) {
      throw new Error('Navegador encerrou antes de iniciar: ' + executavel + ' (código ' + navegador.exitCode + ', sinal ' + navegador.signalCode + '). Confira CHROME_BIN e a instalação.');
    }
    try { porta = (await readFile(resolve(perfil, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; } catch {}
    if (!porta) await aguardar(200);
  }
  if (!porta) throw new Error('DevTools indisponível.');
  const endpoint = 'http://127.0.0.1:' + porta;
  const listar = async () => (await (await fetch(endpoint + '/json/list')).json());
  const alvo = (await listar()).find((item) => item.type === 'page');
  const primeiro = await conectar(alvo);
  await primeiro('Page.navigate', { url });
  await esperar(primeiro, "!!document.querySelector('app-root') && document.readyState !== 'loading'", 'HTML inicial indisponível');
  assert.equal(await avaliar(primeiro, 'document.baseURI'), new URL('/', url).href, 'Base efetiva da aplicação não aponta para a raiz');
  if (demonstracao || benchmarkHistorico) {
    const arquivo = await criarBancoDemonstracao(perfil, benchmarkHistorico?.total ?? null);
    const navegar = async (rotulo) => {
      await esperar(primeiro, "!!document.querySelector('nav a')", 'Menu indisponível');
      await avaliar(primeiro, `Array.from(document.querySelectorAll('nav a')).find(a => a.getAttribute('aria-label') === ${JSON.stringify(rotulo)}).click()`);
    };
    await navegar('Configurações');
    await esperar(primeiro, "!!document.querySelector('.cash-configuracoes-abas')", 'Ajustes indisponível');
    await avaliar(primeiro, "document.querySelector('.cash-configuracoes-abas a[href$=restaurar-dados]').click()");
    await esperar(primeiro, "document.querySelector('#arquivo-restauracao')?.checkVisibility()", 'Restauração indisponível');
    const documento = await primeiro('DOM.getDocument', { depth: 0 });
    const campo = await primeiro('DOM.querySelector', { nodeId: documento.root.nodeId, selector: '#arquivo-restauracao' });
    assert.ok(campo.nodeId);
    await primeiro('DOM.setFileInputFiles', { nodeId: campo.nodeId, files: [arquivo] });
    await esperar(primeiro, "!!document.querySelector('#restaurar-dados input[type=checkbox]')", 'Confirmação ausente');
    await avaliar(primeiro, "document.querySelector('#restaurar-dados input[type=checkbox]').click()");
    await esperar(primeiro, "Array.from(document.querySelectorAll('app-configuracoes-page button')).some(b => b.textContent.trim() === 'Restaurar backup' && !b.disabled)", 'Botão restaurar indisponível');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('app-configuracoes-page button')).find(b => b.textContent.trim() === 'Restaurar backup').click()");
    await esperar(primeiro, "document.querySelector('app-configuracoes-page')?.innerText.includes('Banco restaurado. Cópia de segurança:')", 'Demonstração não restaurada');
    if (benchmarkHistorico) {
      const bytes = (await readFile(arquivo)).byteLength;
      assert.ok(bytes <= 32 * 1024 * 1024, 'Fixture excede limite de restauração.');
      await medirHistorico({
        comando: primeiro,
        avaliar: (expressao, timeout) => avaliar(primeiro, expressao, timeout),
        esperar: (expressao, descricao) => esperar(primeiro, expressao, descricao),
        navegar,
        opcoes: benchmarkHistorico,
        identidade: buildEsperado,
        bytes,
      });
    } else {
    let capturas;
    if (pastaCapturasRelease) {
      capturas = resolve(pastaCapturasRelease);
    } else if (gerarCapturas) {
      await mkdir(resolve('.test-build'), { recursive: true });
      capturas = await mkdtemp(resolve('.test-build', 'demo-'));
    }
    async function salvarCaptura(nome) {
      if (!capturas) return;
      if (pastaCapturasRelease && !capturasRelease.has(nome)) return;
      const imagem = await primeiro('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      const dados = Buffer.from(imagem.data, 'base64');
      if (pastaCapturasRelease) validarCapturaRelease(nome, dados);
      await writeFile(resolve(capturas, nome), dados, { flag: 'wx' });
    }
    let combinacoesDemonstracao = 0;
    for (const tema of ['escuro', 'claro']) {
      await avaliar(primeiro, `if (document.documentElement.dataset.tema !== ${JSON.stringify(tema)}) { document.querySelector('.cash-perfil-abrir').click(); document.querySelector('.cash-tema-alternar').click(); }`);
      await esperar(primeiro, `document.documentElement.dataset.tema === ${JSON.stringify(tema)}`, 'Tema da captura não aplicado');
      const coresTema = tema === 'claro'
        ? { fundo: 'rgb(246, 246, 247)', cabecalho: 'rgb(250, 250, 251)', superficie: '#ffffff', acao: '#7045c4', selecao: '#eee8f7', chrome: '#f6f6f7' }
        : { fundo: 'rgb(18, 18, 20)', cabecalho: 'rgb(25, 25, 28)', superficie: '#202024', acao: '#b69af7', selecao: '#30283e', chrome: '#121214' };
      assert.ok(await avaliar(primeiro, `(() => {
        const cores = ${JSON.stringify(coresTema)};
        const estilo = getComputedStyle(document.documentElement);
        return getComputedStyle(document.body).backgroundColor === cores.fundo &&
          getComputedStyle(document.querySelector('.cash-header')).backgroundColor === cores.cabecalho &&
          estilo.getPropertyValue('--superficie').trim() === cores.superficie &&
          estilo.getPropertyValue('--acao-primaria').trim() === cores.acao &&
          estilo.getPropertyValue('--fundo-selecao').trim() === cores.selecao &&
          document.querySelector('meta[name="theme-color"]').content === cores.chrome;
      })()`), 'Contrato de cores Obsidian Violet: ' + tema);
      await navegar('Configurações');
      await esperar(primeiro, `!!document.querySelector('a[href$="#aparencia"]')`, 'Aparência indisponível');
      await avaliar(primeiro, `document.querySelector('a[href$="#aparencia"]').click()`);
      await esperar(primeiro, `document.querySelector('#tema-${tema}')?.checked && !document.querySelector('#navegacao-dock')`, 'Aparência não reflete tema atual');
      for (const largura of [320, 390, 1440, 3440]) {
        await primeiro('Emulation.setDeviceMetricsOverride', { width: largura, height: 900, deviceScaleFactor: 1, mobile: false });
        await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport de Aparência não aplicado');
        assert.ok(await avaliar(primeiro, `(() => {
          const paineis = [...document.querySelectorAll('#aparencia > app-painel.cash-panel')];
          const referencia = getComputedStyle(document.querySelector('#restaurar-dados'));
          if (paineis.length !== 2) return false;
          const [tema, movimento] = paineis.map(painel => painel.getBoundingClientRect());
          return paineis.every(painel => {
            const estilo = getComputedStyle(painel);
            const caixa = painel.getBoundingClientRect();
            return estilo.backgroundColor === referencia.backgroundColor &&
              estilo.borderRadius === referencia.borderRadius &&
              estilo.borderTopWidth === referencia.borderTopWidth &&
              estilo.paddingInlineStart === referencia.paddingInlineStart &&
              caixa.width > 0 && painel.scrollWidth <= painel.clientWidth + 1 &&
              caixa.right <= document.documentElement.clientWidth + 1 &&
              [...painel.querySelectorAll('label')].every(rotulo => rotulo.getBoundingClientRect().height >= 44);
          }) && Math.abs(tema.width - movimento.width) <= 1 && movimento.top >= tema.bottom + 16;
        })()`), 'Painéis de Aparência divergentes: ' + tema + '/' + largura);
        if (largura === 390 || largura === 1440) await salvarCaptura('aparencia-paineis-' + largura + '-' + tema + '.png');
      }
      await navegar('Dashboard');
      await esperar(primeiro, "!!document.querySelector('app-dashboard-page')", 'Início indisponível para captura');
      for (const largura of [390, 1440]) {
        await primeiro('Emulation.setDeviceMetricsOverride', { width: largura, height: 900, deviceScaleFactor: 1, mobile: false });
        await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport do popover não aplicado');
        for (const painel of ['busca', 'perfil']) {
          const seletor = JSON.stringify('.cash-' + painel + '-abrir');
          await avaliar(primeiro, `document.querySelector(${seletor}).focus(); document.querySelector(${seletor}).click()`);
          await esperar(primeiro, `!!document.querySelector('#cash-${painel}:popover-open')`, 'Popover indisponível');
          await aguardar(200);
          await salvarCaptura(painel + '-' + largura + '-' + tema + '.png');
          await avaliar(primeiro, `document.querySelector('#cash-${painel}').hidePopover()`);
        }
      }
      assert.ok(await avaliar(primeiro, `(() => {
        const rodape = document.querySelector('.cash-rodape');
        const estado = rodape.querySelector('[data-conexao]');
        return rodape.checkVisibility() && rodape.getBoundingClientRect().height <= 44 &&
          estado.dataset.conexao === (navigator.onLine ? 'online' : 'offline') &&
          !!rodape.querySelector('a[href$="#backup-dados"]');
      })()`), 'Barra de estado fora do contrato');
      await avaliar(primeiro, "Object.defineProperty(navigator, 'onLine', { configurable: true, value: false }); window.dispatchEvent(new Event('offline'))");
      await esperar(primeiro, "document.querySelector('[data-conexao]').dataset.conexao === 'offline'", 'Rodapé não indicou offline');
      await avaliar(primeiro, "Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); window.dispatchEvent(new Event('online'))");
      await esperar(primeiro, "document.querySelector('[data-conexao]').dataset.conexao === 'online'", 'Rodapé não indicou online');
      await avaliar(primeiro, "delete navigator.onLine; window.dispatchEvent(new Event(navigator.onLine ? 'online' : 'offline'))");
      for (const painel of ['atalhos', 'versao']) {
        await avaliar(primeiro, `document.querySelector('[popovertarget="cash-rodape-${painel}"]').focus(); document.querySelector('[popovertarget="cash-rodape-${painel}"]').click()`);
        await esperar(primeiro, `!!document.querySelector('#cash-rodape-${painel}:popover-open')`, 'Popover do rodapé indisponível');
        await aguardar(200);
        assert.ok(await avaliar(primeiro, `(() => {
          const r = document.querySelector('#cash-rodape-${painel}').getBoundingClientRect();
          return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= document.querySelector('.cash-rodape').getBoundingClientRect().top;
        })()`), 'Popover do rodapé encobre barra de estado');
        if (painel === 'versao') {
          assert.equal(await avaliar(primeiro, "document.querySelector('#cash-rodape-versao [data-build-commit]')?.getAttribute('data-build-commit') ?? null"), buildEsperado.commit);
        }
        await salvarCaptura('rodape-' + painel + '-' + tema + '.png');
        await avaliar(primeiro, `document.querySelector('#cash-rodape-${painel}').hidePopover()`);
      }
      for (const [rotulo, rota, evidencia] of [
        ['Dashboard', 'dashboard', null],
        ['Transações', 'transacoes', 'Mercado exemplo'],
        ['Fixos', 'fixos', 'Moradia exemplo'],
        ['Carteira', 'carteira', 'Cartão exemplo'],
        ['Planejamento', 'planejamento', '20%'],
        ['Configurações', 'configuracoes', null],
      ]) {
        await navegar(rotulo);
        await esperar(primeiro, 'location.pathname === ' + JSON.stringify(base + rota), 'Rota incorreta: ' + rota);
        await esperar(primeiro, '!!document.querySelector(' + JSON.stringify('app-' + rota + '-page') + ')', 'Rota indisponível');
        if (evidencia) await esperar(primeiro, 'document.querySelector("main")?.innerText.includes(' + JSON.stringify(evidencia) + ')', 'Dados fictícios ausentes: ' + rota);
        for (const largura of [320, 390, 768, 1440, 3440]) {
          await primeiro('Emulation.setDeviceMetricsOverride', { width: largura, height: 900, deviceScaleFactor: 1, mobile: false });
          await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport não aplicado');
          await aguardarLayoutEstavel(primeiro, rota + '/' + largura + '/' + tema);
          assert.ok(await avaliar(primeiro, 'document.documentElement.scrollWidth <= innerWidth + 1'), 'Overflow na demonstração: ' + rota + '/' + largura);
          assert.ok(await avaliar(primeiro, `(() => {
            const cabecalho = document.querySelector('header.cash-header');
            const rodape = document.querySelector('footer.cash-rodape');
            const acoes = [...cabecalho.querySelectorAll('.cash-header-acoes button')];
            const limiteRodape = rodape.getBoundingClientRect();
            const rodapeCorreto = innerWidth < 768
              ? !rodape.checkVisibility()
              : rodape.checkVisibility() && limiteRodape.top >= 0 && limiteRodape.bottom <= innerHeight + 1 &&
                rodape.querySelector('[data-versao]').textContent.trim() === ${JSON.stringify(versaoEsperada)};
            return rodapeCorreto &&
              acoes.every((botao) => {
                const r = botao.getBoundingClientRect();
                return r.width >= 44 && r.height >= 44 && r.right <= document.documentElement.clientWidth + 1;
              });
          })()`), 'Cabeçalho ou rodapé fora da estrutura: ' + rota + '/' + largura);
          const medidas = await avaliar(primeiro, `(() => {
            const main = document.querySelector('main');
            const pagina = main.querySelector('app-' + ${JSON.stringify(rota)} + '-page > section');
            const limite = main.getBoundingClientRect();
            const quadro = pagina.getBoundingClientRect();
            const botoes = [...pagina.querySelectorAll('.cash-botao, .cash-acao-principal, .cash-acao-secundaria')]
              .filter((botao) => botao.checkVisibility())
              .map((botao) => [botao.getBoundingClientRect().height, getComputedStyle(botao).fontSize]);
            return {
              botoes,
              desalinhamento: Math.abs((quadro.left - limite.left) - (limite.right - quadro.right)),
              larguraPagina: quadro.width,
              margemMain: Math.abs(parseFloat(getComputedStyle(main).marginLeft) - parseFloat(getComputedStyle(main).marginRight)),
            };
          })()`);
          assert.ok(medidas.botoes.every(([altura, fonte]) => altura >= 44 && fonte === '14px'), 'Botão fora do padrão: ' + rota + '/' + largura);
          if (largura === 3440) {
            assert.ok(medidas.margemMain <= 2 && medidas.desalinhamento <= 2, 'Área de leitura desalinhada: ' + rota);
            assert.ok(medidas.larguraPagina <= 1440, 'Área de leitura larga demais: ' + rota);
          }
          if (rota === 'carteira' && largura === 1440) {
            await primeiro('Emulation.setDeviceMetricsOverride', { width: 1440, height: 768, deviceScaleFactor: 1, mobile: false });
            await avaliar(primeiro, 'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
            await avaliar(primeiro, "document.querySelector('.cash-rolagem').scrollTop = 0");
            assert.ok(await avaliar(primeiro, "document.querySelector('.cash-rodape').getBoundingClientRect().bottom <= innerHeight + 1"), 'Rodapé da Carteira não visível no desktop de 768px de altura');
            await avaliar(primeiro, "document.querySelector('.cash-rolagem').scrollTo(0, document.querySelector('.cash-rolagem').scrollHeight)");
            assert.ok(await avaliar(primeiro, "document.querySelector('.cash-rodape').getBoundingClientRect().top >= document.querySelector('main').getBoundingClientRect().bottom - 1"), 'Rodapé encobre conteúdo final da Carteira');
            await primeiro('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
            await avaliar(primeiro, "document.querySelector('.cash-rolagem').scrollTop = 0");
          }
          if (rota === 'dashboard') {
            assert.ok(await avaliar(primeiro, `(() => {
              const quadro = document.querySelector('.cash-resumo-inicial').getBoundingClientRect();
              const resumo = document.querySelector('.cash-resumo-principal').getBoundingClientRect();
              const modos = document.querySelector('.cash-dashboard-modos').getBoundingClientRect();
              const lista = document.querySelector('.cash-dashboard-lista').getBoundingClientRect();
              return resumo.bottom <= modos.top + 1 && modos.bottom <= lista.top + 1 &&
                [resumo, modos, lista].every(r => Math.abs(r.left - quadro.left) <= 2 && Math.abs(r.right - quadro.right) <= 2);
            })()`), 'Resumo, modos e movimentações devem ocupar linhas consecutivas: ' + largura + '/' + tema);
          }
          if (largura <= 390) {
            if (['transacoes', 'carteira', 'fixos', 'planejamento'].includes(rota)) {
              assert.ok(await avaliar(primeiro, `(() => {
                const cabecalho = document.querySelector('.cash-cabecalho-compacto');
                const titulo = cabecalho.querySelector('h1').getBoundingClientRect();
                const acao = cabecalho.querySelector('button').getBoundingClientRect();
                const alinhado = innerWidth <= 359
                  ? titulo.bottom <= acao.top + 1
                  : titulo.right <= acao.left && Math.abs((titulo.top + titulo.bottom) - (acao.top + acao.bottom)) <= 2;
                return alinhado && acao.height >= 44;
              })()`), 'Composição do título e ação incorreta em ' + rota + '/' + largura);
            }
            // Medir texto renderizado por palavra, não apenas o tamanho do contêiner.
            const palavrasDivididas = await avaliar(primeiro, `(() => {
              const seletores = 'main h1, .cash-historico-modos button, .cash-configuracoes-abas a';
              const erros = [];
              for (const elemento of document.querySelectorAll(seletores)) {
                if (!elemento.checkVisibility()) continue;
                const walker = document.createTreeWalker(elemento, NodeFilter.SHOW_TEXT);
                for (let no = walker.nextNode(); no; no = walker.nextNode()) {
                  for (const palavra of no.textContent.matchAll(/\\S+/g)) {
                    const intervalo = document.createRange();
                    intervalo.setStart(no, palavra.index);
                    intervalo.setEnd(no, palavra.index + palavra[0].length);
                    const retangulos = Array.from(intervalo.getClientRects()).filter(r => r.width > 0);
                    const linhas = new Set(retangulos.map(r => Math.round(r.top)));
                    if (linhas.size > 1) erros.push(palavra[0]);
                  }
                }
              }
              return erros;
            })()`);
            assert.deepEqual(palavrasDivididas, [], 'Palavras quebradas no layout: ' + rota + '/' + largura + '/' + tema);
            const seletor = {
              dashboard: '.cash-recentes li',
              transacoes: '.cash-lista-item',
              planejamento: 'progress',
            }[rota];
            if (seletor) {
              await avaliar(primeiro, 'window.scrollTo(0, 0)');
              const limite = rota === 'transacoes' ? 550 : 760;
              const posicao = await avaliar(primeiro, `(() => {
                const item = document.querySelector(${JSON.stringify(seletor)});
                return item?.getBoundingClientRect().top ?? null;
              })()`);
              assert.ok(posicao > 0 && posicao <= limite, 'Conteúdo principal abaixo do limite: ' + rota + '/' + largura + ' (' + posicao + ' px)');
            }
          }
          if (auditoria && [390, 1440].includes(largura)) {
            await auditoria.auditar(primeiro, rota + '/' + largura + '/' + tema);
          }
          await salvarCaptura(rota + '-' + largura + '-' + tema + '.png');
          if (rota === 'planejamento' && largura === 390) {
            await avaliar(primeiro, "document.querySelector('#editar-planejamento').click()");
            await esperar(primeiro, "document.querySelector('#edicao-planejamento')?.checkVisibility() && document.querySelector('#editar-planejamento')?.getAttribute('aria-expanded') === 'true'", 'Edição de metas não foi exibida');
            await auditoria?.auditar(primeiro, 'planejamento/edicao/390/' + tema);
            await salvarCaptura('planejamento-edicao-390-' + tema + '.png');
            await avaliar(primeiro, "document.querySelector('#editar-planejamento').click()");
            await esperar(primeiro, "!document.querySelector('#edicao-planejamento')?.checkVisibility() && document.querySelector('#editar-planejamento')?.getAttribute('aria-expanded') === 'false'", 'Edição de metas não recolheu');
          }
          if (largura === 390 && ['transacoes', 'fixos'].includes(rota)) {
            const periodo = "document.querySelector('.cash-periodo-aplicado').textContent.trim()";
            const inicial = await avaliar(primeiro, periodo);
            const abrir = "document.querySelector('app-botao-filtros button').click()";
            const aplicar = "document.querySelector('.cash-dialogo-rodape .cash-acao-principal').click()";
            await avaliar(primeiro, abrir);
            await esperar(primeiro, "!!document.querySelector('.cash-filtro-periodo app-input-data')", 'Mês ausente nos filtros: ' + rota);
            await avaliar(primeiro, "document.querySelector('.cash-filtro-periodo button[aria-label=\"Mês anterior\"]').click()");
            assert.equal(await avaliar(primeiro, periodo), inicial, 'Período publicado durante edição: ' + rota);
            await avaliar(primeiro, aplicar);
            await esperar(primeiro, periodo + ' !== ' + JSON.stringify(inicial), 'Mês anterior não aplicado: ' + rota);
            await avaliar(primeiro, abrir);
            await esperar(primeiro, "!!document.querySelector('.cash-dialogo-rodape .cash-acao-secundaria')", 'Limpar indisponível: ' + rota);
            await avaliar(primeiro, "document.querySelector('.cash-dialogo-rodape .cash-acao-secundaria').click()");
            await avaliar(primeiro, aplicar);
            await esperar(primeiro, periodo + ' === ' + JSON.stringify(inicial), 'Mês atual não restaurado: ' + rota);
          }
          if (rota === 'configuracoes' && largura === 390) {
            const abas = await avaliar(primeiro, `Array.from(document.querySelectorAll('.cash-configuracoes-abas a'), link => link.hash.slice(1))`);
            assert.deepEqual(abas, ['backup-dados', 'restaurar-dados', 'aparencia', 'notificacoes', 'sobre'], 'Seções de Configurações divergentes');
            // Visitar todas as seções e retornar à inicial, sem manter uma segunda lista parcial.
            for (const aba of [...abas.slice(1), abas[0]]) {
              await avaliar(primeiro, `document.querySelector('.cash-configuracoes-abas a[href$="#${aba}"]').click()`);
              await esperar(primeiro, `(() => {
                const painel = document.getElementById(${JSON.stringify(aba)});
                const visiveis = [...document.querySelectorAll('.cash-configuracoes > .cash-configuracoes-coluna')].filter(secao => secao.checkVisibility());
                const atuais = [...document.querySelectorAll('.cash-configuracoes-abas a[aria-current="location"]')];
                return painel?.checkVisibility() && visiveis.length === 1 && visiveis[0].contains(painel) && atuais.length === 1 && atuais[0].hash === '#' + ${JSON.stringify(aba)};
              })()`, 'Seção ativa ou exclusividade de Ajustes incorreta: ' + aba);
              if (aba === 'sobre') {
                assert.equal(await avaliar(primeiro, "document.querySelector('#sobre [data-versao]').textContent.trim()"), versaoEsperada);
                assert.equal(await avaliar(primeiro, "document.querySelector('#sobre [data-build-commit]')?.getAttribute('data-build-commit') ?? null"), buildEsperado.commit);
                assert.equal(await avaliar(primeiro, "document.querySelector('#sobre [data-build-execucao]')?.getAttribute('data-build-execucao') ?? null"), buildEsperado.execucao);
              }
              if (aba !== 'backup-dados') {
                await auditoria?.auditar(primeiro, 'configuracoes/' + aba + '/390/' + tema);
                await salvarCaptura('configuracoes-' + aba + '-390-' + tema + '.png');
              }
            }
          }
          if (rota === 'configuracoes' && [390, 1440].includes(largura)) {
            const abrirSenha = "Array.from(document.querySelectorAll('#backup-dados button')).find(b => b.textContent.trim() === 'Criar backup')";
            const dialogoSenhaDemo = "document.querySelector('app-senha-backup dialog[open]')";
            await avaliar(primeiro, abrirSenha + '.focus(); ' + abrirSenha + '.click()');
            await esperar(primeiro, "!!document.getElementById('senha-backup-manual')", 'Jornada indisponível na demonstração');
            await aguardarLayoutEstavel(primeiro, 'backup/jornada/' + largura + '/' + tema);
            if (!(await avaliar(primeiro, `(() => {
              const progresso = document.querySelector('app-senha-backup dialog[open] .cash-senha-progresso');
              return progresso?.getAttribute('role') === 'group'
                && progresso.getAttribute('aria-label') === 'Progresso da criação'
                && progresso.querySelector('.cash-senha-estado')?.textContent.trim() === 'Etapa 1 de 2'
                && progresso.querySelector('div')?.getAttribute('aria-hidden') === 'true';
            })()`))) throw new Error('Semântica inválida no progresso da senha: etapa 1');
            await auditoria?.auditar(primeiro, 'backup/jornada-criacao/' + largura + '/' + tema);
            await salvarCaptura('backup-jornada-criacao-' + largura + '-' + tema + '.png');
            await avaliar(primeiro, `(() => {
              const campo = document.getElementById('senha-backup-manual');
              campo.value = 'Senha fictícia exclusiva demo 27!';
              campo.dispatchEvent(new Event('input', { bubbles: true }));
            })()`);
            const continuar = dialogoSenhaDemo + ".querySelector('button[type=submit]')";
            await esperar(primeiro, '!' + continuar + '.disabled', 'Requisitos não habilitaram continuação na demonstração');
            await avaliar(primeiro, continuar + '.click()');
            await esperar(primeiro, "!!document.getElementById('confirmar-senha-backup-manual')", 'Confirmação não abriu na demonstração');
            await aguardarLayoutEstavel(primeiro, 'backup/confirmacao/' + largura + '/' + tema);
            if (!(await avaliar(primeiro, `(() => {
              const progresso = document.querySelector('app-senha-backup dialog[open] .cash-senha-progresso');
              return progresso?.getAttribute('role') === 'group'
                && progresso.getAttribute('aria-label') === 'Progresso da criação'
                && progresso.querySelector('.cash-senha-estado')?.textContent.trim() === 'Etapa 2 de 2'
                && progresso.querySelector('div')?.getAttribute('aria-hidden') === 'true';
            })()`))) throw new Error('Semântica inválida no progresso da senha: etapa 2');
            await auditoria?.auditar(primeiro, 'backup/jornada-confirmacao/' + largura + '/' + tema);
            await salvarCaptura('backup-jornada-confirmacao-' + largura + '-' + tema + '.png');
            await avaliar(primeiro, dialogoSenhaDemo + ".dispatchEvent(new Event('cancel', { cancelable: true }))");
            await esperar(primeiro, '!' + dialogoSenhaDemo + ' && document.activeElement === ' + abrirSenha, 'Jornada não restaurou foco na demonstração');
          }
          if (rota === 'dashboard' && [390, 1440].includes(largura)) {
            await avaliar(primeiro, "document.querySelector('[data-dashboard-modo=analise]').click()");
            await esperar(primeiro, "!!document.querySelector('.cash-dashboard-analise .apexcharts-svg') && !document.querySelector('.cash-recentes')", 'Análise não apareceu no lugar das movimentações');
            assert.ok(await avaliar(primeiro, 'document.documentElement.scrollWidth <= innerWidth + 1'), 'Análise excedeu a largura em ' + largura);
            assert.ok(await avaliar(primeiro, `(() => {
              const trilho = document.querySelector('.cash-trilho-graficos');
              const larguraEsperada = innerWidth < 1200 ? trilho.clientWidth : (trilho.clientWidth - 16) / 2;
              return Math.abs(trilho.firstElementChild.getBoundingClientRect().width - larguraEsperada) <= 2;
            })()`), 'Gráfico comprimido no trilho em ' + largura);
            await auditoria?.auditar(primeiro, 'dashboard/analise/' + largura + '/' + tema);
            const seletorDados = "document.querySelector('app-grafico-apex .cash-grafico-dados app-botao button')";
            const dialogoDados = "document.querySelector('app-grafico-apex app-dialogo-adaptativo dialog[open]')";
            await esperar(primeiro, '!!' + seletorDados, 'Alternativa textual ausente');
            await avaliar(primeiro, seletorDados + '.focus(); ' + seletorDados + '.click()');
            await esperar(primeiro, dialogoDados + "?.querySelectorAll('tbody tr').length > 0", 'Tabela de dados indisponível');
            await aguardarLayoutEstavel(primeiro, 'alternativa textual/' + largura + '/' + tema, 15_000);
            assert.ok(await avaliar(primeiro, `(() => {
              const dialogo = ${dialogoDados};
              const tabela = dialogo.querySelector('table');
              const caixa = dialogo.getBoundingClientRect();
              return !!tabela.querySelector('caption') && tabela.querySelectorAll('thead th[scope=col]').length === 2 &&
                [...tabela.querySelectorAll('tbody tr')].every(linha => linha.querySelector('th[scope=row]')?.textContent.trim() && linha.querySelector('td')?.textContent.includes('R$')) &&
                caixa.left >= -1 && caixa.right <= innerWidth + 1 && caixa.top >= -1 && caixa.bottom <= innerHeight + 1;
            })()`), 'Dados tabulares ou geometria do diálogo incorretos');
            assert.ok(await avaliar(primeiro, `(() => {
              const corpo = ${dialogoDados}.querySelector('.cash-dialogo-corpo');
              corpo.focus();
              return corpo.tabIndex === 0 && document.activeElement === corpo;
            })()`), 'Área rolável da tabela não aceita foco de teclado');
            await auditoria?.auditar(primeiro, 'dashboard/dados/' + largura + '/' + tema);
            await salvarCaptura('dashboard-dados-' + largura + '-' + tema + '.png');
            await clicarFundoDialogo(primeiro, dialogoDados, largura === 390);
            await esperar(primeiro, '!' + dialogoDados + ' && document.activeElement === ' + seletorDados, 'Diálogo de dados não restaurou foco');
            await salvarCaptura('dashboard-analise-' + largura + '-' + tema + '.png');
            // O gráfico de categorias usa @defer (on viewport) dentro do trilho horizontal.
            // Trazer o placeholder à área visível, como no smoke dos gráficos offline.
            const categoria = 'app-top-categorias-apex';
            await esperar(primeiro, `(() => {
              const elemento = document.querySelector('${categoria}');
              const alvo = elemento ?? document.querySelector('[data-grafico-pendente="${categoria}"]');
              if (!alvo) return false;
              alvo.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
              return !!elemento?.querySelector('.apexcharts-svg');
            })()`, 'Gráfico de categorias deferido não renderizou em ' + largura + '/' + tema);
            await aguardarLayoutEstavel(primeiro, 'rótulos de categorias/' + largura + '/' + tema, 15_000);
            // As animações SVG do ApexCharts não aparecem necessariamente em document.getAnimations().
            // Aguardar a montagem e exibição de todos os rótulos, sem confundir isso com aprovação.
            const seletorRotulos = 'app-top-categorias-apex .apexcharts-datalabels text';
            await esperar(primeiro, `(() => {
              const rotulos = [...document.querySelectorAll(${JSON.stringify(seletorRotulos)})].filter(el => el.textContent.trim());
              return rotulos.length === 4 && rotulos.every(el => {
                // SVG text não precisa ter uma caixa CSS própria para estar renderizado.
                const caixa = el.getBBox();
                const estilo = getComputedStyle(el);
                return caixa.width > 0 && caixa.height > 0 &&
                  estilo.visibility === 'visible' && estilo.display !== 'none' &&
                  !el.closest('.apexcharts-element-hidden');
              });
            })()`, 'Rótulos das categorias não ficaram visíveis em ' + largura + '/' + tema);
            const rotulos = await avaliar(primeiro, `(() => {
              return [...document.querySelectorAll(${JSON.stringify(seletorRotulos)})]
                .filter(el => el.textContent.trim()).map(el => {
                  const fundo = el.previousElementSibling;
                  if (fundo?.tagName.toLowerCase() !== 'rect') {
                    throw new Error('Fundo SVG ausente para o rótulo ' + el.textContent.trim());
                  }
                  const texto = getComputedStyle(el);
                  const estiloFundo = getComputedStyle(fundo);
                  const caixa = fundo.getBBox();
                  const caixaTexto = el.getBBox();
                  const tolerancia = 0.5;
                  return {
                    valor: el.textContent.trim(),
                    texto: texto.fill,
                    opacidadeTexto: Number(texto.fillOpacity) * Number(texto.opacity),
                    fundo: estiloFundo.fill,
                    opacidadeFundo: Number(estiloFundo.fillOpacity) * Number(estiloFundo.opacity),
                    cobertura: caixa.width > 0 && caixa.height > 0 &&
                      caixa.x <= caixaTexto.x + tolerancia &&
                      caixa.y <= caixaTexto.y + tolerancia &&
                      caixa.x + caixa.width >= caixaTexto.x + caixaTexto.width - tolerancia &&
                      caixa.y + caixa.height >= caixaTexto.y + caixaTexto.height - tolerancia,
                  };
                });
            })()`);
            assert.equal(rotulos.length, 4, 'Quantidade de rótulos divergente');
            for (const rotulo of rotulos) {
              assert.equal(rotulo.texto, 'rgb(255, 255, 255)', JSON.stringify(rotulo));
              assert.equal(rotulo.fundo, 'rgb(32, 32, 36)', JSON.stringify(rotulo));
              assert.equal(rotulo.opacidadeTexto, 1, JSON.stringify(rotulo));
              assert.equal(rotulo.opacidadeFundo, 1, JSON.stringify(rotulo));
              assert.ok(rotulo.cobertura, 'Fundo não cobre o texto: ' + JSON.stringify(rotulo));
            }
            await salvarCaptura('dashboard-categorias-' + largura + '-' + tema + '.png');
            await avaliar(primeiro, "document.querySelector('[data-dashboard-modo=lista]').click()");
            await esperar(primeiro, "!!document.querySelector('.cash-recentes') && !document.querySelector('.cash-dashboard-analise')", 'Lista não reapareceu após a captura');
          }
          if (rota === 'transacoes' && [320, 390, 1440].includes(largura)) {
            const capturar = async (nome, seletor) => {
              await esperar(primeiro, '!!document.querySelector(' + JSON.stringify(seletor) + ')', 'Sobreposição não abriu: ' + nome);
              await aguardar(300);
              if (largura === 390) {
                await auditoria?.auditar(primeiro, nome + '/390/' + tema);
              }
              await salvarCaptura(nome + '-' + largura + '-' + tema + '.png');
              await avaliar(primeiro, 'document.querySelector(' + JSON.stringify(seletor) + ").dispatchEvent(new Event('cancel', { cancelable: true }))");
              await esperar(primeiro, '!document.querySelector(' + JSON.stringify(seletor) + ')', 'Sobreposição não fechou: ' + nome);
            };
            await avaliar(primeiro, "[...document.querySelectorAll('.cash-lista-item button')].find(b => b.textContent.trim() === 'Excluir').click()");
            await capturar('confirmacao-exclusao', 'app-dialogo-confirmacao dialog[open]');
            const botaoFiltros = 'document.querySelector("app-botao-filtros button")';
            await avaliar(primeiro, botaoFiltros + '.focus(); ' + botaoFiltros + '.click()');
            await esperar(primeiro, "!!document.querySelector('.cash-dialogo-rodape app-acoes-filtros')", 'Ações dos filtros ausentes no rodapé');
            await aguardar(300);
            assert.ok(await avaliar(primeiro, "document.querySelector('.cash-dialogo-rodape button:last-child').getBoundingClientRect().bottom <= innerHeight"), 'Aplicar filtros ficou fora da tela');
            const campoFiltro = "document.querySelector('.cash-dialogo-lateral input[type=search]')";
            const dentro = await avaliar(primeiro, `(() => {
              const campo = ${campoFiltro};
              campo.value = 'rascunho descartável';
              campo.dispatchEvent(new Event('input', { bubbles: true }));
              const r = campo.getBoundingClientRect();
              return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
            })()`);
            for (const [type, x, y] of [
              ['mousePressed', dentro.x, dentro.y],
              ['mouseReleased', 4, 4],
            ]) {
              await primeiro('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
            }
            assert.ok(await avaliar(primeiro, "!!document.querySelector('.cash-dialogo-lateral[open]')"), 'Arraste para fora fechou os filtros');
            if (largura <= 390) {
              await primeiro('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 4, y: 4 }] });
              await primeiro('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            } else {
              for (const type of ['mousePressed', 'mouseReleased']) {
                await primeiro('Input.dispatchMouseEvent', { type, x: 4, y: 4, button: 'left', clickCount: 1 });
              }
            }
            await esperar(primeiro, "!document.querySelector('.cash-dialogo-lateral[open]')", 'Clique fora não fechou filtros');
            await esperar(primeiro, 'document.activeElement === ' + botaoFiltros, 'Foco não voltou ao botão de filtros');
            await avaliar(primeiro, botaoFiltros + '.click()');
            await esperar(primeiro, `${campoFiltro}?.value === ''`, 'Clique fora aplicou o rascunho');
            await esperar(primeiro, "!!document.querySelector('.cash-filtro-periodo app-input-data') && !document.querySelector('.cash-analise-transacoes > app-input-data')", 'Período fora dos filtros de Transações');
            await capturar('filtros-transacoes', '.cash-dialogo-lateral[open]');
            await avaliar(primeiro, 'document.querySelector("#abrir-transacao").click()');
            await esperar(primeiro, '!!document.querySelector("#formulario-transacao")', 'Cadastro não abriu para captura');
            await avaliar(primeiro, 'document.querySelector("#formulario-transacao app-pagamento-select button").click()');
            await capturar('seletor-pagamento', 'app-pagamento-select dialog[open]');
            await avaliar(primeiro, 'document.querySelector("#formulario-transacao app-input-data button").click()');
            await capturar('calendario-transacao', '#formulario-transacao app-input-data dialog[open]');
            await avaliar(primeiro, 'document.querySelector("#formulario-transacao").closest("dialog").dispatchEvent(new Event("cancel", { cancelable: true }))');
            await esperar(primeiro, '!document.querySelector("#formulario-transacao")', 'Cadastro não fechou após captura');
          }
          combinacoesDemonstracao++;
        }
      }
    }
    assert.equal(combinacoesDemonstracao, 60, 'Matriz de demonstração incompleta.');
    console.log('Matriz com dados fictícios: ' + combinacoesDemonstracao + ' combinações aprovadas.');
    // Interações premium no banco fictício, depois das capturas canônicas.
    await primeiro('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await navegar('Dashboard');
    await esperar(primeiro, "!!document.querySelector('[data-indicador=despesas]')", 'Indicador premium ausente');
    const periodoAplicado = "document.querySelector('.cash-periodo-aplicado')?.textContent.trim()";
    const periodoInicial = await avaliar(primeiro, periodoAplicado);
    const abrirFiltrosInicio = "document.querySelector('app-dashboard-page app-botao-filtros button').click()";
    const selecionarHistorico = "document.querySelector('.cash-filtro-periodo app-modo-periodo button:last-child').click()";
    assert.ok(periodoInicial && periodoInicial !== 'Todo o histórico');
    assert.equal(await avaliar(primeiro, "!!document.querySelector('app-dashboard-page app-modo-periodo')"), false);
    await avaliar(primeiro, abrirFiltrosInicio);
    await esperar(primeiro, "!!document.querySelector('.cash-filtro-periodo app-modo-periodo')", 'Período ausente nos filtros');
    await avaliar(primeiro, selecionarHistorico);
    assert.equal(await avaliar(primeiro, periodoAplicado), periodoInicial, 'Período mudou antes de aplicar');
    await avaliar(primeiro, "document.querySelector('.cash-dialogo-lateral').dispatchEvent(new Event('cancel', { cancelable: true }))");
    await esperar(primeiro, "!document.querySelector('.cash-dialogo-lateral[open]')", 'Filtro não fechou ao cancelar o período');
    await avaliar(primeiro, abrirFiltrosInicio);
    await esperar(primeiro, "!!document.querySelector('.cash-filtro-periodo app-input-data')", 'Período cancelado reapareceu ao abrir os filtros');
    await avaliar(primeiro, selecionarHistorico);
    await avaliar(primeiro, "document.querySelector('.cash-dialogo-rodape .cash-acao-principal').click()");
    await esperar(primeiro, periodoAplicado + " === 'Todo o histórico'", 'Histórico não foi aplicado');
    await avaliar(primeiro, abrirFiltrosInicio);
    await esperar(primeiro, "!!document.querySelector('.cash-dialogo-rodape .cash-acao-secundaria')", 'Limpar filtros indisponível');
    await avaliar(primeiro, "document.querySelector('.cash-dialogo-rodape .cash-acao-secundaria').click()");
    await avaliar(primeiro, "document.querySelector('.cash-dialogo-rodape .cash-acao-principal').click()");
    await esperar(primeiro, periodoAplicado + ' === ' + JSON.stringify(periodoInicial), 'Limpar não restaurou o mês atual');
    await avaliar(primeiro, "document.querySelector('[data-dashboard-modo=analise]').click()");
    await esperar(primeiro, "!!document.querySelector('.cash-dashboard-analise .cash-trilho-graficos')", 'Gráficos indisponíveis antes do teste de privacidade');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('app-dashboard-page button')).find(b => b.getAttribute('aria-label') === 'Ocultar valores').click()");
    await esperar(primeiro, "!document.querySelector('[data-indicador=despesas]') && !document.querySelector('app-objetivo-economia-card') && !document.querySelector('app-dashboard-page .cash-dashboard-graficos')", 'Privacidade visual não ocultou resumo, objetivo ou gráficos');
    for (const [rotulo, pagina, seletor] of [
      ['Transações', 'app-transacoes-page', '.cash-lista'],
      ['Fixos', 'app-fixos-page', 'app-botao'],
      ['Carteira', 'app-carteira-page', '.cash-cartao-premium'],
      ['Planejamento', 'app-planejamento-page', 'progress'],
    ]) {
      await navegar(rotulo);
      await esperar(primeiro, `!!document.querySelector('[data-valores-ocultos]') && !!document.querySelector('${pagina} h1')`, 'Privacidade global ausente em ' + rotulo);
      assert.equal(await avaliar(primeiro, `document.querySelector('${pagina} ${seletor}') === null`), true);
    }
    await recarregar(primeiro);
    await esperar(primeiro, "!!document.querySelector('[data-valores-ocultos]') && !document.querySelector('app-planejamento-page progress')", 'Privacidade não persistiu após recarga');
    await avaliar(primeiro, "document.querySelector('.cash-notificacoes-abrir').click()");
    await esperar(primeiro, "!!document.querySelector('.cash-central[open] [data-notificacoes-ocultas]') && !document.querySelector('.cash-central .cash-central-item:not([data-notificacao-backup])')", 'Detalhes financeiros de notificações expostos');
    await avaliar(primeiro, "document.querySelector('.cash-central .cash-busca-cabecalho button').click()");
    await navegar('Dashboard');
    const mostrarValores = "document.querySelector('app-dashboard-page button[aria-label=\"Mostrar valores\"]')";
    await esperar(primeiro, '!!' + mostrarValores, 'Controle de privacidade indisponível no Dashboard');
    assert.equal(await avaliar(primeiro, "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'N', shiftKey: true, bubbles: true, cancelable: true }))"), true);
    await avaliar(primeiro, mostrarValores + '.click()');
    await esperar(primeiro, "!!document.querySelector('[data-indicador=despesas]')", 'Resumo não reapareceu');
    assert.equal(await avaliar(primeiro, "!!document.querySelector('app-novo-gasto-modal dialog[open]')"), false, 'Atalho abriu formulário ao revelar valores');
    await avaliar(primeiro, "document.querySelector('app-dashboard-page .cash-resumo-link').click()");
    await esperar(primeiro, "new URLSearchParams(location.search).get('tipo') === 'despesa' && !!document.querySelector('app-transacoes-page .cash-lista')", 'Navegação filtrada do Dashboard falhou');
    assert.ok(await avaliar(primeiro, "document.querySelector('.cash-historico-modos button[aria-pressed=true]')?.checkVisibility() && document.querySelector('.cash-historico-acoes .cash-acao-secundaria')?.checkVisibility()"), 'Modo e exportação devem estar visíveis sem abrir opções');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('app-transacoes-page button')).find(b => b.textContent.trim() === 'Combinado').click()");
    await esperar(primeiro, "!!Array.from(document.querySelectorAll('app-transacoes-page button[aria-pressed]')).find(b => b.textContent.includes('Alimentação'))", 'Barra de categoria ausente');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('app-transacoes-page button[aria-pressed]')).find(b => b.textContent.includes('Alimentação')).click()");
    await esperar(primeiro, "document.querySelectorAll('app-transacoes-page .cash-lista-item').length === 1 && document.querySelector('app-transacoes-page .cash-lista-item').innerText.includes('Mercado exemplo')", 'Filtro gráfico não atualizou lista');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('app-transacoes-page button[aria-pressed]')).find(b => b.textContent.includes('Alimentação')).click()");
    await esperar(primeiro, "document.querySelectorAll('app-transacoes-page .cash-lista-item').length === 4", 'Remoção da categoria não preservou filtro de despesas');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('app-transacoes-page button')).find(b => b.textContent.trim() === 'Semanal').click()");
    await esperar(primeiro, "!!Array.from(document.querySelectorAll('app-transacoes-page button[aria-pressed]')).find(b => b.textContent.includes('Semana de'))", 'Agrupamento semanal ausente');
    await avaliar(primeiro, "[...document.querySelectorAll('app-transacoes-page button[aria-pressed]')].find(b => b.textContent.includes('Semana de')).click()");
    await esperar(primeiro, "document.querySelector('app-transacoes-page').innerText.includes('Remover recorte:')", 'Recorte temporal não foi aplicado');
    await avaliar(primeiro, 'document.querySelector("app-transacoes-page app-botao-filtros button").click()');
    await esperar(primeiro, '!!document.querySelector("app-transacoes-page .cash-dialogo-lateral[open]")', 'Filtros não abriram para limpar recorte');
    await avaliar(primeiro, "[...document.querySelectorAll('app-acoes-filtros button')].find(b => b.textContent.trim() === 'Limpar').click()");
    await avaliar(primeiro, "[...document.querySelectorAll('app-acoes-filtros button')].find(b => b.textContent.trim() === 'Aplicar filtros').click()");
    await esperar(primeiro, "!document.querySelector('app-transacoes-page').innerText.includes('Remover recorte:') && document.querySelectorAll('app-transacoes-page .cash-lista-item').length === 5", 'Limpar filtros não removeu o recorte temporal');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('app-transacoes-page button')).find(b => b.textContent.trim() === 'Gráficos').click()");
    await recarregar(primeiro);
    await esperar(primeiro, "Array.from(document.querySelectorAll('app-transacoes-page button[aria-pressed=true]')).some(b => b.textContent.trim() === 'Gráficos') && !document.querySelector('app-transacoes-page .cash-lista')", 'Preferência de gráficos perdida após reload');
    await navegar('Carteira');
    await esperar(primeiro, "!!document.querySelector('app-carteira-page .cash-cartao-premium')", 'Cartão visual ausente');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('app-carteira-page .cash-carteira-selecao button')).find(b => b.textContent.includes('Cartão viagens')).click()");
    await esperar(primeiro, "document.querySelector('app-carteira-page .cash-cartao-premium:not(.cash-cartao-saindo)')?.innerText.includes('Cartão viagens') && document.querySelector('app-carteira-page .cash-carteira-atividade').innerText.includes('Transporte exemplo')", 'Seleção do cartão não atualizou atividade');
    await esperar(primeiro, "!document.querySelector('.cash-cartao-saindo, .cash-cartao-entrando')", 'Transição do cartão não encerrou');
    assert.ok(await avaliar(primeiro, "(() => { const palco = document.querySelector('.cash-carteira-palco').getBoundingClientRect(); const cartao = document.querySelector('.cash-cartao-premium').getBoundingClientRect(); const atividade = document.querySelector('.cash-carteira-atividade').getBoundingClientRect(); return Math.abs((palco.left + palco.right) - (cartao.left + cartao.right)) <= 2 && atividade.top >= palco.bottom; })()"), 'Cartão deve estar centralizado e atividade abaixo');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('app-carteira-page a')).find(a => a.textContent.trim() === 'Ver todas as transações').click()");
    await esperar(primeiro, "new URLSearchParams(location.search).get('pagamento') === 'demo-cartao-2' && !!document.querySelector('app-transacoes-page')", 'Carteira não navegou com filtro de pagamento');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('app-transacoes-page button')).find(b => b.textContent.trim() === 'Lista').click()");
    await esperar(primeiro, "document.querySelectorAll('app-transacoes-page .cash-lista-item').length === 1 && document.querySelector('app-transacoes-page .cash-lista-item').innerText.includes('Transporte exemplo')", 'Histórico da carteira contém registros indevidos');
    // O formulário recolhível não perde rascunho e aceita ativação pelo teclado.
    await esperar(primeiro, "!!document.querySelector('#abrir-transacao')", 'Ação de cadastro ausente');
    await esperar(primeiro, "!document.querySelector('#formulario-transacao')", 'Formulário deveria iniciar recolhido');
    await primeiro('Page.bringToFront');
    await avaliar(primeiro, "document.querySelector('#abrir-transacao').focus()");
    await esperar(primeiro, "document.activeElement === document.querySelector('#abrir-transacao')", 'Ação de cadastro não recebeu foco');
    await primeiro('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
    await primeiro('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await esperar(primeiro, "!!document.querySelector('#formulario-transacao')", 'Teclado não abriu formulário');
    await avaliar(primeiro, "(() => { const campo = document.querySelector('#descricao-transacao'); campo.value = 'Rascunho de acessibilidade'; campo.dispatchEvent(new Event('input', { bubbles: true })); campo.closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true })); })()");
    await esperar(primeiro, "!document.querySelector('#formulario-transacao')", 'Formulário não recolheu');
    await avaliar(primeiro, "document.querySelector('#abrir-transacao').click()");
    await esperar(primeiro, "!!document.querySelector('#formulario-transacao') && document.querySelector('#descricao-transacao').value === 'Rascunho de acessibilidade'", 'Rascunho perdido ao recolher');
    await avaliar(primeiro, "document.querySelector('#formulario-transacao').closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))");
    await esperar(primeiro, "!document.querySelector('#formulario-transacao')", 'Modal não fechou antes de navegar');
    await navegar('Carteira');
    await esperar(primeiro, "!!document.querySelector('.cash-carteira-selecao button')", 'Controles dos cartões ausentes');
    assert.equal(await avaliar(primeiro, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"), false, 'Rascunho fora da rota precisa proteger a saída');
    await navegar('Transações');
    await esperar(primeiro, "document.querySelector('#abrir-transacao')?.textContent.includes('Continuar rascunho')", 'Navegação descartou o rascunho de transação');
    await avaliar(primeiro, "document.querySelector('#abrir-transacao').click()");
    await esperar(primeiro, "document.querySelector('#descricao-transacao')?.value === 'Rascunho de acessibilidade'", 'Retorno não recuperou a descrição do rascunho');
    await avaliar(primeiro, "document.querySelector('#formulario-transacao').closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))");
    await esperar(primeiro, "!document.querySelector('#formulario-transacao')", 'Modal não fechou após recuperar o rascunho');
    await avaliar(primeiro, "document.querySelector('#abrir-transacao').click()");
    await esperar(primeiro, "!!document.querySelector('#formulario-transacao')", 'Rascunho indisponível para descarte');
    await avaliar(primeiro, "[...document.querySelectorAll('#formulario-transacao button')].find(b => b.textContent.trim() === 'Descartar').click()");
    await esperar(primeiro, "!!document.querySelector('app-dialogo-confirmacao dialog[open]')", 'Descarte não confirmou');
    await avaliar(primeiro, "document.querySelector('app-dialogo-confirmacao dialog[open] app-botao button').click()");
    await esperar(primeiro, "!document.querySelector('#formulario-transacao')", 'Rascunho não descartado');
    await navegar('Carteira');
    await esperar(primeiro, "!!document.querySelector('.cash-carteira-selecao button')", 'Controles dos cartões ausentes após sair de Transações');
    await avaliar(primeiro, "document.querySelector('.cash-carteira-selecao button').click(); document.querySelector('.cash-carteira-selecao button').focus()");
    await esperar(primeiro, "document.activeElement === document.querySelector('.cash-carteira-selecao button')", 'Primeiro cartão não recebeu foco');
    await primeiro('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    await primeiro('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    await esperar(primeiro, "document.querySelectorAll('.cash-carteira-selecao button')[1].getAttribute('aria-pressed') === 'true' && document.activeElement === document.querySelectorAll('.cash-carteira-selecao button')[1]", 'Seta não atualizou seleção e foco');
    await primeiro('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await esperar(primeiro, "matchMedia('(prefers-reduced-motion: reduce)').matches && getComputedStyle(document.querySelector('.cash-cartao-premium')).animationName === 'none'", 'Movimento reduzido não respeitado na carteira');
    await navegar('Dashboard');
    await esperar(primeiro, "!!document.querySelector('.cash-valor-atualizado')", 'Indicador animado ausente');
    assert.equal(await avaliar(primeiro, "getComputedStyle(document.querySelector('.cash-valor-atualizado')).animationName"), 'none', 'Movimento reduzido não respeitado no Dashboard');
    async function abrirAparenciaMovimento() {
      await navegar('Configurações');
      const seletor = 'a[href$="#aparencia"]';
      await esperar(primeiro, `!!document.querySelector(${JSON.stringify(seletor)})`, 'Aparência indisponível');
      await avaliar(primeiro, `document.querySelector(${JSON.stringify(seletor)}).click()`);
      await esperar(primeiro, "document.querySelector('#aparencia')?.checkVisibility()", 'Aparência não abriu');
    }
    async function escolherMovimento(preferencia, efetivo) {
      await avaliar(primeiro, `document.querySelector('#movimento-${preferencia}').click()`);
      await esperar(primeiro, `document.querySelector('#movimento-${preferencia}')?.checked && document.documentElement.dataset.movimento === '${efetivo}'`, 'Preferência de movimento não aplicada: ' + preferencia);
    }
    await abrirAparenciaMovimento();
    assert.equal(await avaliar(primeiro, "document.querySelector('#movimento-sistema').checked && document.documentElement.dataset.movimento === 'reduzido'"), true, 'Padrão não segue o sistema');
    await escolherMovimento('completas', 'completo');
    await navegar('Dashboard');
    await esperar(primeiro, "!!document.querySelector('.cash-valor-atualizado') && getComputedStyle(document.querySelector('.cash-valor-atualizado')).animationName !== 'none'", 'Escolha explícita não ativou animação CSS');
    await abrirAparenciaMovimento();
    await recarregar(primeiro);
    await esperar(primeiro, "document.querySelector('#movimento-completas')?.checked && document.documentElement.dataset.movimento === 'completo'", 'Preferência completa não persistiu');
    await primeiro('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await escolherMovimento('reduzidas', 'reduzido');
    await navegar('Dashboard');
    await esperar(primeiro, "!!document.querySelector('.cash-valor-atualizado') && getComputedStyle(document.querySelector('.cash-valor-atualizado')).animationName === 'none'", 'Escolha reduzida não desativou animação CSS');
    await abrirAparenciaMovimento();
    await recarregar(primeiro);
    await esperar(primeiro, "document.querySelector('#movimento-reduzidas')?.checked && document.documentElement.dataset.movimento === 'reduzido'", 'Preferência reduzida não persistiu');
    await escolherMovimento('sistema', 'completo');
    await primeiro('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await esperar(primeiro, "document.documentElement.dataset.movimento === 'reduzido'", 'Mudança do sistema não foi aplicada em tempo real');
    await primeiro('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await esperar(primeiro, "document.documentElement.dataset.movimento === 'completo'", 'Retorno do sistema não foi aplicado');
    console.log('Acessibilidade premium: teclado, foco, rascunho e três preferências de movimento confirmados.');
    await navegar('Carteira');
    await esperar(primeiro, "!!document.querySelector('.cash-carteira-selecao button')", 'Cartões indisponíveis para arquivamento');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('.cash-carteira-selecao button')).find(b => b.textContent.includes('Cartão viagens')).click()");
    await esperar(primeiro, "document.querySelector('.cash-cartao-premium:not(.cash-cartao-saindo)')?.innerText.includes('Cartão viagens')", 'Cartão alvo não selecionado');
    const acaoCartao = texto => "Array.from(document.querySelectorAll('.cash-carteira-acoes button')).find(b => b.textContent.trim() === " + JSON.stringify(texto) + ").click()";
    const confirmarCartao = async texto => {
      await avaliar(primeiro, acaoCartao(texto));
      await esperar(primeiro, "!!document.querySelector('app-dialogo-confirmacao dialog[open]')", 'Confirmação de cartão não abriu');
      await avaliar(primeiro, "document.querySelector('app-dialogo-confirmacao dialog[open] app-botao button').click()");
      await esperar(primeiro, "!document.querySelector('app-dialogo-confirmacao dialog[open]')", 'Confirmação de cartão não fechou');
    };
    await confirmarCartao('Arquivar');
    await esperar(primeiro, "document.querySelector('.cash-cartao-premium:not(.cash-cartao-saindo)')?.innerText.includes('Arquivado') && document.querySelector('.cash-carteira-atividade').innerText.includes('Transporte exemplo')", 'Arquivamento perdeu histórico');
    await recarregar(primeiro);
    await esperar(primeiro, "!!document.querySelector('.cash-carteira-selecao button')", 'Carteira não reabriu');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('.cash-carteira-selecao button')).find(b => b.textContent.includes('Cartão viagens')).click()");
    await esperar(primeiro, "document.querySelector('.cash-cartao-premium:not(.cash-cartao-saindo)')?.innerText.includes('Arquivado')", 'Arquivamento não persistiu');
    await navegar('Transações');
    await esperar(primeiro, "!!document.querySelector('#abrir-transacao')", 'Cadastro indisponível');
    await avaliar(primeiro, "document.querySelector('#abrir-transacao').click()");
    await esperar(primeiro, "!!document.querySelector('#formulario-transacao app-pagamento-select button')", 'Seletor indisponível');
    await avaliar(primeiro, "document.querySelector('#formulario-transacao app-pagamento-select button').click()");
    await esperar(primeiro, "!!document.querySelector('app-pagamento-select dialog[open] button[data-valor=demo-cartao-1]')", 'Cartão ativo não disponível');
    assert.equal(await avaliar(primeiro, "!!document.querySelector('app-pagamento-select dialog[open] button[data-valor=demo-cartao-2]')"), false, 'Cartão arquivado oferecido para nova transação');
    await avaliar(primeiro, "document.querySelector('app-pagamento-select dialog[open]').dispatchEvent(new Event('cancel', { cancelable: true }))");
    await esperar(primeiro, "!document.querySelector('app-pagamento-select dialog[open]')", 'Seletor não fechou');
    await avaliar(primeiro, "document.querySelector('#formulario-transacao').closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))");
    await esperar(primeiro, "!document.querySelector('#formulario-transacao')", 'Cadastro não fechou');
    await navegar('Carteira');
    await esperar(primeiro, "!!document.querySelector('.cash-carteira-selecao button')", 'Carteira indisponível para reativar');
    await avaliar(primeiro, "Array.from(document.querySelectorAll('.cash-carteira-selecao button')).find(b => b.textContent.includes('Cartão viagens')).click()");
    await esperar(primeiro, "Array.from(document.querySelectorAll('.cash-carteira-acoes button')).some(b => b.textContent.trim() === 'Reativar')", 'Reativação indisponível');
    await confirmarCartao('Reativar');
    await esperar(primeiro, "Array.from(document.querySelectorAll('.cash-carteira-acoes button')).some(b => b.textContent.trim() === 'Arquivar') && document.querySelector('.cash-carteira-atividade').innerText.includes('Transporte exemplo')", 'Reativação perdeu histórico');
    console.log('Arquivamento, persistência, exclusão das novas opções e reativação confirmados.');
    await navegar('Fixos');
    await esperar(primeiro, "!!document.querySelector('.cash-fixo-linha')", 'Gastos fixos indisponíveis para teste de competência');
    await avaliar(primeiro, "document.querySelector('app-botao-filtros button').click()");
    await esperar(primeiro, "!!document.querySelector('.cash-filtro-periodo app-input-data')", 'Filtro de competência indisponível');
    await avaliar(primeiro, "document.querySelector('.cash-filtro-periodo button[aria-label=\"Mês anterior\"]').click()");
    await avaliar(primeiro, "document.querySelector('.cash-dialogo-rodape .cash-acao-principal').click()");
    const localizarMoradia = "Array.from(document.querySelectorAll('.cash-fixo-linha')).find(linha => linha.innerText.includes('Moradia exemplo'))";
    await esperar(primeiro, localizarMoradia + "?.innerText.includes('Registrar pagamento')", 'Parcela anterior não disponível');
    await avaliar(primeiro, "Array.from((" + localizarMoradia + ").querySelectorAll('button')).find(b => b.textContent.trim() === 'Registrar pagamento').click()");
    await esperar(primeiro, "!!document.querySelector('#data-pagamento-fixo-campo')", 'Diálogo de pagamento não abriu');
    const competenciaAnterior = await avaliar(primeiro, "(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); })()");
    assert.ok(await avaliar(primeiro, "document.querySelector('#data-pagamento-fixo-campo').closest('dialog').innerText.includes(" + JSON.stringify(competenciaAnterior) + ")"), 'Competência da parcela incorreta');
    await avaliar(primeiro, "Array.from(document.querySelector('#data-pagamento-fixo-campo').closest('dialog').querySelectorAll('button')).find(b => b.textContent.trim() === 'Confirmar pagamento').click()");
    await esperar(primeiro, "!document.querySelector('#data-pagamento-fixo-campo') && " + localizarMoradia + "?.innerText.includes('Pagamento registrado')", 'Pagamento não quitou a competência selecionada');
    await navegar('Transações');
    await esperar(primeiro, "Array.from(document.querySelectorAll('.cash-transacao-linha')).some(linha => linha.innerText.includes('Moradia exemplo') && linha.innerText.includes(" + JSON.stringify(competenciaAnterior) + "))", 'Histórico não exibiu competência anterior na data efetiva');
    console.log('Pagamento de competência anterior registrado na data efetiva e exibido no histórico.');
    await navegar('Fixos');
    await esperar(primeiro, localizarMoradia + "?.innerText.includes('Registrar pagamento')", 'Competência atual indisponível para reajuste');
    const gatilhoAcoesFixo = localizarMoradia + ".querySelector('.cash-menu-gatilho')";
    const menuFixo = localizarMoradia + ".querySelector('.cash-menu-acoes')";
    await avaliar(primeiro, gatilhoAcoesFixo + '.focus()');
    const alturaFixo = await avaliar(primeiro, localizarMoradia + '.getBoundingClientRect().height');
    await avaliar(primeiro, gatilhoAcoesFixo + '.click()');
    await esperar(primeiro, menuFixo + "?.matches(':popover-open') && " + gatilhoAcoesFixo + ".getAttribute('aria-expanded') === 'true' && document.activeElement === " + menuFixo + ".querySelector('button[data-acao=editar]')", 'Menu contextual não abriu ou não recebeu foco');
    assert.equal(await avaliar(primeiro, localizarMoradia + '.getBoundingClientRect().height'), alturaFixo, 'Menu alterou altura da linha');
    assert.ok(await avaliar(primeiro, `(() => {
      const caixa = ${menuFixo}.getBoundingClientRect();
      return caixa.left >= 0 && caixa.right <= innerWidth + 1 && caixa.top >= 0 && caixa.bottom <= innerHeight + 1;
    })()`), 'Menu contextual fora da tela');
    await auditoria?.auditar(primeiro, 'fixos/menu-acoes');
    await salvarCaptura('fixos-menu-acoes.png');
    await primeiro('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await primeiro('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await esperar(primeiro, '!' + menuFixo + ".matches(':popover-open') && document.activeElement === " + gatilhoAcoesFixo, 'Escape não fechou menu ou restaurou foco');
    await avaliar(primeiro, gatilhoAcoesFixo + '.click()');
    await esperar(primeiro, menuFixo + ".matches(':popover-open')", 'Menu não reabriu');
    if (await avaliar(primeiro, '!!' + menuFixo + ".querySelector('button[data-acao=excluir]')")) {
      await avaliar(primeiro, menuFixo + ".querySelector('button[data-acao=excluir]').click()");
      await esperar(primeiro, "!!document.querySelector('app-dialogo-confirmacao dialog[open]')", 'Exclusão não exigiu confirmação');
      await avaliar(primeiro, "document.querySelector('app-dialogo-confirmacao dialog[open]').dispatchEvent(new Event('cancel', { cancelable: true }))");
      await esperar(primeiro, "!document.querySelector('app-dialogo-confirmacao dialog[open]') && document.activeElement === " + gatilhoAcoesFixo, 'Cancelar exclusão não restaurou foco');
      await avaliar(primeiro, gatilhoAcoesFixo + '.click()');
      await esperar(primeiro, menuFixo + ".matches(':popover-open')", 'Menu não reabriu após cancelar exclusão');
    }
    await avaliar(primeiro, menuFixo + ".querySelector('button[data-acao=editar]').click()");
    await esperar(primeiro, "!!document.querySelector('#formulario-fixo app-input-moeda input')", 'Edição de recorrência indisponível');
    await avaliar(primeiro, "(() => { const moeda = document.querySelector('#formulario-fixo app-input-moeda input'); moeda.value = '160000'; moeda.dispatchEvent(new Event('input', { bubbles: true })); })()");
    await avaliar(primeiro, "document.querySelector('#formulario-fixo button[type=submit]').click()");
    await esperar(primeiro, "!document.querySelector('#formulario-fixo') && " + localizarMoradia + "?.innerText.includes('1.600,00')", 'Reajuste não aplicado na competência atual');
    await esperar(primeiro, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))", 'Reajuste salvo deixou proteção de saída ativa');
    await avaliar(primeiro, "document.querySelector('app-botao-filtros button').click()");
    await esperar(primeiro, "!!document.querySelector('.cash-filtro-periodo app-input-data')", 'Filtro de competência indisponível após reajuste');
    await avaliar(primeiro, "document.querySelector('.cash-filtro-periodo button[aria-label=\"Mês anterior\"]').click()");
    await avaliar(primeiro, "document.querySelector('.cash-dialogo-rodape .cash-acao-principal').click()");
    await esperar(primeiro, "(() => { const linha = " + localizarMoradia + "; return linha?.innerText.includes('1.450,00') && linha.innerText.includes('Condições anteriores') && linha.innerText.includes('Pagamento registrado'); })()", 'Reajuste alterou condições ou pagamento anteriores');
    assert.equal(await avaliar(primeiro, '!!' + menuFixo + ".querySelector('button[data-acao=excluir]')"), false, 'Exclusão oferecida a recorrência com versões');
    console.log('Menu de ações, cancelamento, reajuste e histórico da competência anterior confirmados.');

    // Conferir os três formulários sem gravar dados financeiros nem simular sucesso.
    for (const [rota, acao, modal, campo] of [
      ['Fixos', 'Novo fixo', '#formulario-fixo', 'input[formControlName=descricao]'],
      ['Carteira', 'Adicionar cartão', '#formulario-cartao', '#nome-cartao'],
      ['Dashboard', 'Novo gasto', 'app-novo-gasto-modal dialog[open]', 'input[formControlName=descricao]'],
    ]) {
      await navegar(rota);
      const seletor = JSON.stringify(modal);
      const seletorCampo = JSON.stringify(campo);
      const abrir = `[...document.querySelectorAll('main button')].find(b => b.textContent.trim() === ${JSON.stringify(acao)})`;
      await esperar(primeiro, '!!(' + abrir + ')', 'Ação de cadastro indisponível: ' + rota);
      await avaliar(primeiro, '(' + abrir + ').click()');
      await esperar(primeiro, '!!document.querySelector(' + seletor + ')', 'Formulário não abriu: ' + rota);
      await aguardarLayoutEstavel(primeiro, rota + '/formulario');
      await auditoria?.auditar(primeiro, rota + '/formulario');
      const dialogoCadastro = `document.querySelector(${seletor}).closest('dialog')`;
      await clicarFundoDialogo(primeiro, dialogoCadastro);
      await esperar(primeiro, '!document.querySelector(' + seletor + ')', 'Clique fora não fechou formulário sem alterações: ' + rota);
      await avaliar(primeiro, '(' + abrir + ').click()');
      await esperar(primeiro, '!!document.querySelector(' + seletor + ')', 'Formulário não reabriu: ' + rota);
      const entrada = `document.querySelector(${seletor}).querySelector(${seletorCampo})`;
      await avaliar(primeiro, `(() => { const campo = ${entrada}; campo.value = 'Rascunho fictício'; campo.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      assert.equal(await avaliar(primeiro, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"), false, 'Rascunho sem proteção: ' + rota);
      const confirmacao = 'app-dialogo-confirmacao dialog[open]';
      await navegar('Configurações');
      await esperar(primeiro, '!!document.querySelector(' + JSON.stringify(confirmacao) + ')', 'Navegação sem confirmação: ' + rota);
      await avaliar(primeiro, "document.querySelector('" + confirmacao + "').dispatchEvent(new Event('cancel', { cancelable: true }))");
      await esperar(primeiro, entrada + "?.value === 'Rascunho fictício' && !document.querySelector(" + JSON.stringify(confirmacao) + ")", 'Navegação cancelada perdeu o rascunho: ' + rota);
      const fechar = `document.querySelector(${seletor}).closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))`;
      await clicarFundoDialogo(primeiro, dialogoCadastro);
      await esperar(primeiro, '!!document.querySelector(' + JSON.stringify(confirmacao) + ')', 'Clique fora descartaria rascunho sem confirmação: ' + rota);
      await clicarFundoDialogo(primeiro, `document.querySelector('${confirmacao}')`);
      await esperar(primeiro, entrada + "?.value === 'Rascunho fictício' && !document.querySelector(" + JSON.stringify(confirmacao) + ")", 'Rascunho perdido ao cancelar: ' + rota);
      assert.equal(await avaliar(primeiro, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"), false, 'Cancelar descarte liberou proteção: ' + rota);
      await avaliar(primeiro, fechar);
      await esperar(primeiro, '!!document.querySelector(' + JSON.stringify(confirmacao) + ')', 'Confirmação não reabriu: ' + rota);
      await avaliar(primeiro, `document.querySelector('${confirmacao} app-botao button').click()`);
      await esperar(primeiro, '!document.querySelector(' + seletor + ')', 'Descarte não concluído: ' + rota);
      assert.equal(await avaliar(primeiro, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"), true, 'Descarte não liberou saída: ' + rota);
    }
    console.log('Proteção de rascunhos e descarte explícito: Fixos, Carteira e novo gasto.');
    await primeiro('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await abrirAparenciaMovimento();
    await escolherMovimento('completas', 'completo');
    await navegar('Dashboard');
    await recarregar(primeiro);
    const lembrete = 'aside[aria-label="Proteção dos dados"]';
    await esperar(primeiro, '!!document.querySelector(' + JSON.stringify(lembrete) + ')', 'Lembrete de backup indisponível');
    const avisoPresente = '!!document.querySelector(' + JSON.stringify(lembrete) + ')';
    const sino = "document.querySelector('.cash-notificacoes-abrir')";
    const contarNaoLidos = () => avaliar(primeiro, `Number(${sino}?.querySelector('.cash-notificacoes-contador')?.textContent || 0)`);
    const contadorInicial = await contarNaoLidos();
    await avaliar(primeiro, `document.querySelector(${JSON.stringify(lembrete + ' a')}).focus()`);
    for (const largura of [320, 390, 768, 2560, 3440, 1440]) {
      await primeiro('Emulation.setDeviceMetricsOverride', { width: largura, height: 900, deviceScaleFactor: 1, mobile: false });
      const tamanho = await avaliar(primeiro, `(() => {
        const aviso = document.querySelector(${JSON.stringify(lembrete)});
        const caixa = aviso.getBoundingClientRect();
        const host = aviso.closest('app-aviso-recolhivel');
        const sino = document.querySelector('.cash-notificacoes-abrir').getBoundingClientRect();
        const nav = document.querySelector('.cash-nav').getBoundingClientRect();
        return { altura: caixa.height, largura: caixa.width, esquerda: caixa.left, direita: caixa.right, topo: caixa.top, fundo: caixa.bottom, fixo: getComputedStyle(host).position, sinoFundo: sino.bottom, navTopo: nav.top, controles: [...aviso.querySelectorAll('a, button')].map(item => item.getBoundingClientRect().height) };
      })()`);
      assert.equal(tamanho.fixo, 'fixed', 'Aviso não flutua sobre a página');
      assert.ok(tamanho.altura >= 70 && tamanho.altura <= 144 && tamanho.largura >= 280 && tamanho.largura <= 352, 'Tamanho do aviso inadequado: ' + largura);
      assert.ok(tamanho.esquerda >= 8 && tamanho.direita <= largura - 8 && tamanho.topo > tamanho.sinoFundo, 'Aviso fora da área útil: ' + largura);
      if (largura < 768) {
        assert.ok(tamanho.fundo <= tamanho.navTopo - 8, 'Aviso encobre navegação mobile');
        assert.ok(Math.abs(tamanho.esquerda - (largura - tamanho.direita)) <= 1, 'Aviso descentralizado no mobile: ' + largura);
      } else {
        const margemEsperada = Math.max(12, Math.min(largura * .02, 28));
        assert.ok(Math.abs(largura - tamanho.direita - margemEsperada) <= 1, 'Aviso perdeu alinhamento à direita no desktop: ' + largura);
      }
      assert.ok(tamanho.controles.every(altura => altura >= 44), 'Alvo do lembrete de backup pequeno: ' + largura);
      if (largura === 390) await salvarCaptura('backup-aviso-390.png');
    }
    await aguardar(5100);
    assert.equal(await avaliar(primeiro, avisoPresente), true, 'Lembrete sumiu com foco no controle');
    await salvarCaptura('backup-aviso-1440.png');
    const topoConteudo = await avaliar(primeiro, "document.querySelector('app-dashboard-page h1').getBoundingClientRect().top");
    const movimento = await avaliar(primeiro, `new Promise(resolve => {
      const aviso = document.querySelector('app-aviso-recolhivel .aviso');
      const inicial = aviso.getBoundingClientRect();
      const destino = ${sino}.getBoundingClientRect();
      const distancia = caixa => Math.hypot(caixa.x + caixa.width / 2 - destino.x - destino.width / 2, caixa.y + caixa.height / 2 - destino.y - destino.height / 2);
      const prazo = performance.now() + 8500;
      const medir = () => {
        const animacao = aviso.getAnimations().find(item => item.effect?.getTiming().duration === 1000);
        if (animacao && Number(animacao.currentTime) >= 430 && Number(animacao.currentTime) <= 650) {
          const atual = aviso.getBoundingClientRect();
          animacao.pause();
          return resolve({ original: aviso.isConnected && aviso.contains(document.querySelector(${JSON.stringify(lembrete)})), visivel: Number(getComputedStyle(aviso).opacity), distancia: distancia(atual), inicial: distancia(inicial), largura: atual.width, larguraInicial: inicial.width, subiu: atual.top < inicial.top });
        }
        if (performance.now() > prazo || !aviso.isConnected) return resolve(null);
        requestAnimationFrame(medir);
      };
      ${sino}.focus();
      requestAnimationFrame(medir);
    })`, 11000);
    assert.ok(movimento?.original && movimento.visivel >= 0.9 && movimento.subiu, 'O aviso deve subir visível, sem trocar de elemento');
    assert.ok(movimento.distancia < movimento.inicial * 0.75 && movimento.distancia > movimento.inicial * 0.15 && movimento.largura < movimento.larguraInicial && movimento.largura > movimento.larguraInicial * 0.5, 'Trajetória intermediária ilegível');
    assert.equal(await contarNaoLidos(), contadorInicial, 'Contador mudou antes da chegada');
    await salvarCaptura('backup-trajeto-1440.png');
    const chegada = await avaliar(primeiro, `new Promise(resolve => {
      const aviso = document.querySelector('app-aviso-recolhivel .aviso');
      const destino = ${sino};
      const animacao = aviso.getAnimations().find(item => item.effect?.getTiming().duration === 1000);
      if (!animacao) return resolve(null);
      const prazo = performance.now() + 3000;
      let proximo = null;
      const medir = () => {
        const tempo = Number(animacao.currentTime);
        if (aviso.isConnected && tempo >= 840 && tempo < 990) {
          const atual = aviso.getBoundingClientRect();
          const alvo = destino.getBoundingClientRect();
          proximo = { distancia: Math.hypot(atual.x + atual.width / 2 - alvo.x - alvo.width / 2, atual.y + atual.height / 2 - alvo.y - alvo.height / 2), opacidade: Number(getComputedStyle(aviso).opacity) };
        }
        if (!aviso.isConnected) {
          const pulso = destino.getAnimations().some(item => item.effect?.getTiming().duration === 360);
          if (pulso) return resolve({ proximo, pulso });
        }
        if (performance.now() > prazo) return resolve(null);
        requestAnimationFrame(medir);
      };
      animacao.play();
      requestAnimationFrame(medir);
    })`);
    assert.ok(chegada?.pulso && chegada.proximo?.distancia < movimento.inicial * 0.15 && chegada.proximo.opacidade >= 0.8, 'Aviso deve chegar visível ao sino e provocar feedback de chegada');
    await salvarCaptura('backup-chegada-1440.png');
    await esperar(primeiro, '!' + avisoPresente, 'Lembrete não recolheu');
    assert.equal(await avaliar(primeiro, "document.querySelector('app-dashboard-page h1').getBoundingClientRect().top"), topoConteudo, 'Recolhimento deslocou o conteúdo');
    assert.equal(await contarNaoLidos(), contadorInicial + 1, 'Sino não recebeu o aviso');
    assert.equal(await avaliar(primeiro, 'document.documentElement.dataset.avisoRecolhimento'), 'trajeto-concluido', 'Diagnóstico não confirmou a conclusão da trajetória');
    await avaliar(primeiro, `${sino}.click()`);
    const avisoCentral = '[data-notificacao-backup]';
    await esperar(primeiro, `!!document.querySelector('.cash-central[open] ${avisoCentral}')`, 'Backup indisponível na central');
    for (const largura of [320, 390, 1440, 3440]) {
      await primeiro('Emulation.setDeviceMetricsOverride', { width: largura, height: 900, deviceScaleFactor: 1, mobile: false });
      await esperar(primeiro, `innerWidth === ${largura} && (() => {
        const central = document.querySelector('.cash-central');
        const caixa = central.getBoundingClientRect();
        return caixa.left >= -1 && caixa.right <= innerWidth + 1 && caixa.top >= -1 && caixa.bottom <= innerHeight + 1 && central.scrollWidth <= central.clientWidth + 1;
      })()`, 'Central fora da tela: ' + largura);
      assert.equal(await avaliar(primeiro, "document.querySelectorAll('.cash-central details').length"), 0);
      if (largura === 390 || largura === 1440) {
        await auditoria?.auditar(primeiro, 'central/' + largura);
        await salvarCaptura('backup-central-' + largura + '.png');
        await clicarFundoDialogo(primeiro, "document.querySelector('.cash-central[open]')", largura === 390);
        await esperar(primeiro, "!document.querySelector('.cash-central[open]')", 'Clique fora não fechou a central: ' + largura);
        await avaliar(primeiro, `${sino}.focus(); ${sino}.click()`);
        await esperar(primeiro, `!!document.querySelector('.cash-central[open] ${avisoCentral}')`, 'Central não reabriu após clique fora');
      }
    }
    await primeiro('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await avaliar(primeiro, "document.querySelectorAll('.cash-central-filtros button')[2].click()");
    await esperar(primeiro, "document.querySelectorAll('.cash-central-filtros button')[2].getAttribute('aria-pressed') === 'true' && !document.querySelector('.cash-central [data-notificacao-backup]') && !!document.querySelector('.cash-central-lista')", 'Histórico não substituiu a lista ativa');
    await avaliar(primeiro, "document.querySelectorAll('.cash-central-filtros button')[0].click()");
    await esperar(primeiro, `!!document.querySelector('.cash-central[open] ${avisoCentral}')`, 'Retorno ao filtro Todas perdeu o backup');
    await avaliar(primeiro, `document.querySelector('${avisoCentral} a').click()`);
    await esperar(primeiro, "location.pathname === '/configuracoes' && location.hash === '#backup-dados'", 'Lembrete não abriu as opções de backup');
    assert.equal(await contarNaoLidos(), contadorInicial, 'Revisar backup não marcou a notificação como lida');
    await primeiro('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await abrirAparenciaMovimento();
    await escolherMovimento('reduzidas', 'reduzido');
    await avaliar(primeiro, `document.querySelector('.cash-configuracoes-abas a[href$="#backup-dados"]').click()`);
    await esperar(primeiro, "location.hash === '#backup-dados'", 'Backup indisponível');
    await recarregar(primeiro);
    await esperar(primeiro, avisoPresente, 'Lembrete indisponível após reabrir');
    await avaliar(primeiro, `(() => {
      const aviso = document.querySelector('app-aviso-recolhivel .aviso');
      window.cashAnimouBackup = false;
      const observar = () => {
        if (!aviso?.isConnected) return;
        if (aviso.getAnimations().length) window.cashAnimouBackup = true;
        requestAnimationFrame(observar);
      };
      observar();
    })()`);
    await esperar(primeiro, '!' + avisoPresente, 'Lembrete não recolheu em movimento reduzido');
    assert.equal(await avaliar(primeiro, 'window.cashAnimouBackup'), false, 'Movimento reduzido ativou a animação');
    assert.equal(await avaliar(primeiro, 'document.documentElement.dataset.avisoRecolhimento'), 'movimento-reduzido', 'Motivo de ausência de trajetória divergente');
    await avaliar(primeiro, `${sino}.click()`);
    await avaliar(primeiro, `(() => {
      const botao = document.querySelector('${avisoCentral} button[aria-label="Dispensar lembretes de backup"]');
      botao.focus();
      botao.click();
    })()`);
    await esperar(primeiro, `!document.querySelector('${avisoCentral}') && document.activeElement.id === 'cash-central-titulo'`, 'Dispensa não devolveu o foco à central');
    await recarregar(primeiro);
    await esperar(primeiro, `(() => {
      const rotulo = [...document.querySelectorAll('app-destino-backup label')].find(item => item.textContent.includes('Lembrar de proteger meus dados'));
      const preferencia = rotulo?.querySelector('input');
      return preferencia && !preferencia.disabled && !preferencia.checked && !document.querySelector(${JSON.stringify(lembrete)});
    })()`, 'Dispensa do lembrete não persistiu após recarregar');
    await abrirAparenciaMovimento();
    await escolherMovimento('sistema', 'completo');
    console.log('Lembrete de backup: trajetória com opção completa, ausência de trajetória com opção reduzida, foco e dispensa persistente confirmados.');
    auditoria?.finalizar();
    if (pastaCapturasRelease) validarCapturasRelease(capturas);
    console.log('Interações premium: privacidade, filtros, agrupamento, preferência e carteira confirmadas.');
    console.log(gerarCapturas ? 'DEMONSTRACAO_OK: capturas fictícias em ' + capturas : 'DEMONSTRACAO_OK: todos os cenários aprovados, sem gerar imagens.');
    }
  } else {
  const pronto = "!!document.querySelector('app-planejamento-page input[type=range]')";
  const meta = "document.querySelector('app-planejamento-page input[type=range]')?.value === '37'";
  const confirmada = "document.querySelector('app-planejamento-page .cash-resumo-linha strong')?.innerText.includes('37%')";
  await esperar(primeiro, pronto, 'Planejamento não abriu');
  await verificarCsp(primeiro);
  const abrirMetas = "document.querySelector('#editar-planejamento[aria-expanded=false]')?.click()";
  await esperar(primeiro, "!!document.querySelector('#editar-planejamento[aria-expanded=false][aria-controls=edicao-planejamento]') && !document.querySelector('#edicao-planejamento')?.checkVisibility()", 'Edição de metas deveria iniciar recolhida');
  await avaliar(primeiro, abrirMetas);
  await esperar(primeiro, "!!document.querySelector('#editar-planejamento[aria-expanded=true]') && document.querySelector('#edicao-planejamento')?.checkVisibility()", 'Botão não abriu a edição de metas');
  const arvorePlanejamento = await primeiro('Accessibility.getFullAXTree');
  for (const rotulo of ['Renda mensal', 'Total já guardado', 'Objetivo financeiro']) {
    assert.ok(arvorePlanejamento.nodes.some((no) => !no.ignored && no.role.value === 'textbox' && no.name?.value === rotulo), 'Campo monetário sem nome acessível: ' + rotulo);
  }
  const manifestoPwa = await avaliar(primeiro, "(async () => { const link = document.querySelector('link[rel=manifest]'); const resposta = await fetch(link.href); if (!resposta.ok) throw new Error('Manifesto indisponível'); const manifesto = await resposta.json(); return { nome: manifesto.short_name, idioma: manifesto.lang, modo: manifesto.display, inicio: new URL(manifesto.start_url, link.href).pathname, escopo: new URL(manifesto.scope, link.href).pathname, icones: await Promise.all(manifesto.icons.map(async i => { const r = await fetch(new URL(i.src, link.href)); return { status: r.status, tipo: r.headers.get('content-type'), tamanho: (await r.arrayBuffer()).byteLength }; })) }; })()");
  assert.equal(manifestoPwa.nome, 'C#ASH');
  assert.equal(manifestoPwa.idioma, 'pt-BR');
  assert.equal(manifestoPwa.modo, 'standalone');
  assert.equal(manifestoPwa.inicio, base);
  assert.equal(manifestoPwa.escopo, base);
  assert.ok(manifestoPwa.icones.length >= 2 && manifestoPwa.icones.every(i => i.status === 200 && i.tipo === 'image/svg+xml' && i.tamanho > 0), 'Ícones PWA inválidos');
  console.log('Manifesto PWA, escopo, URL inicial e ícones confirmados.');
  for (const largura of [320, 390, 768, 1024, 1280, 1440, 2560, 3440]) {
    await primeiro('Emulation.setDeviceMetricsOverride', { width: largura, height: 900, deviceScaleFactor: 1, mobile: false });
    await esperar(primeiro, "innerWidth === " + largura, 'Viewport não aplicado');
    const medidas = await avaliar(primeiro, "(() => ({ largura: document.documentElement.clientWidth, documento: document.documentElement.scrollWidth, links: [...document.querySelectorAll('nav a')].map(a => ({ altura: a.getBoundingClientRect().height, esquerda: a.getBoundingClientRect().left, direita: a.getBoundingClientRect().right })), ativo: document.querySelector('nav a[aria-current=page]')?.getAttribute('aria-label') }))()");
    assert.ok(await avaliar(primeiro, verificarCabecalho), 'Zonas do cabeçalho se sobrepõem: ' + largura);
    assert.equal(medidas.links.length, 6);
    assert.equal(medidas.ativo, 'Planejamento');
    assert.ok(medidas.links.every(link => link.altura >= 44 && link.esquerda >= 0 && link.direita <= medidas.largura + 1), 'Navegação fora do viewport: ' + largura);
    console.log('Navegação responsiva validada em ' + largura + ' px; largura do documento: ' + medidas.documento);
  }
  await primeiro('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  assert.ok(await avaliar(primeiro, verificarCabecalho), 'Menu superior indisponível');
  assert.equal(await avaliar(primeiro, "document.querySelector('.cash-sidebar-controle') === null"), true);
  await avaliar(primeiro, "document.querySelector('nav a[aria-label=Configurações]').click()");
  await esperar(primeiro, `!!document.querySelector('a[href$="#aparencia"]')`, 'Aparência indisponível');
  await avaliar(primeiro, `document.querySelector('a[href$="#aparencia"]').click()`);
  await esperar(primeiro, "document.querySelector('#aparencia')?.checkVisibility() && !!document.querySelector('#tema-escuro') && !document.querySelector('[name=navegacao-desktop]')", 'Preferência removida ainda aparece');
  await avaliar(primeiro, "document.querySelector('#tema-claro').click()");
  await esperar(primeiro, "document.documentElement.dataset.tema === 'claro'", 'Tema claro não aplicado pelas configurações');
  await avaliar(primeiro, "document.querySelector('#tema-escuro').click()");
  await esperar(primeiro, "document.documentElement.dataset.tema === 'escuro'", 'Tema escuro não aplicado pelas configurações');
  for (const preferenciaAntiga of ['dock', 'invalido', 'superior']) {
    await avaliar(primeiro, `localStorage.setItem('csharp-cash-ui-navegacao-desktop', ${JSON.stringify(preferenciaAntiga)})`);
    await recarregar(primeiro);
    await esperar(primeiro, verificarCabecalho, 'Preferência antiga interferiu na navegação: ' + preferenciaAntiga);
    assert.equal(await avaliar(primeiro, "document.querySelector('.cash-shell').hasAttribute('data-navegacao-desktop')"), false);
  }
  for (const largura of [768, 1024, 1280, 1440, 2560, 3440]) {
    await primeiro('Emulation.setDeviceMetricsOverride', { width: largura, height: 900, deviceScaleFactor: 1, mobile: false });
    await esperar(primeiro, "innerWidth === " + largura, 'Viewport não aplicado');
    await esperar(primeiro, verificarCabecalho, 'Menu superior inválido em ' + largura);
  }
  await primeiro('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
  await esperar(primeiro, "innerWidth === 390 && document.querySelectorAll('.cash-nav a').length === 6 && document.querySelector('.cash-nav').getBoundingClientRect().bottom === innerHeight", 'Menu mobile mudou');
  console.log('Navegação única: preferências antigas ignoradas, temas preservados e menu inferior mobile intacto.');
  await avaliar(primeiro, "document.querySelector('nav a[aria-label=Planejamento]').click()");
  await esperar(primeiro, pronto, 'Planejamento não reabriu');
  await primeiro('Emulation.clearDeviceMetricsOverride');
  await avaliar(primeiro, abrirMetas);
  await avaliar(primeiro, "(() => { const campo = document.querySelector('app-planejamento-page input[type=range]'); for (const valor of ['35', '36', '37']) { campo.value = valor; campo.dispatchEvent(new Event('input', { bubbles: true })); campo.dispatchEvent(new Event('change', { bubbles: true })); } return true; })()");
  await avaliar(primeiro, "document.querySelector('nav a[aria-label=Carteira]').click()");
  await esperar(primeiro, "!!document.querySelector('app-carteira-page')", 'Navegação não aguardou a gravação do planejamento');
  await avaliar(primeiro, "document.querySelector('nav a[aria-label=Planejamento]').click()");
  await esperar(primeiro, meta, 'Último valor não foi preservado ao sair do planejamento');
  await esperar(primeiro, confirmada, 'Configuração não confirmada pela interface');
  assert.equal(await avaliar(primeiro, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"), true, 'Gravação concluída não deve bloquear recarga');
  console.log('Gravação da configuração confirmada pela interface.');

  const nova = await primeiro('Target.createTarget', { url });
  const alvoSegundo = (await listar()).find((item) => item.id === nova.targetId);
  if (!alvoSegundo) throw new Error('Segunda aba indisponível.');
  const segundo = await conectar(alvoSegundo);
  await esperar(segundo, "document.body?.innerText.includes('outra aba')", 'Segunda aba não foi bloqueada');
  console.log('Acesso concorrente bloqueado entre abas reais.');

  // Encerrar a aba de verdade: navegar para about:blank não comprova a
  // destruição do documento/Worker anterior (por exemplo, com BFCache).
  const fechamento = await segundo('Target.closeTarget', { targetId: alvo.id });
  assert.equal(fechamento.success, true, 'Chrome não confirmou fechamento da primeira aba');
  const limiteFechamento = Date.now() + 10000;
  while ((await listar()).some(item => item.id === alvo.id)) {
    if (Date.now() >= limiteFechamento) throw new Error('Primeira aba permaneceu aberta');
    await aguardar(100);
  }
  await segundo('Page.bringToFront');
  const consultarLocks = "navigator.locks.query().then(estado => ({ held: estado.held.filter(l => l.name === 'csharp-cash-sqlite').length, pending: estado.pending.filter(l => l.name === 'csharp-cash-sqlite').length }))";
  await esperar(segundo, consultarLocks + '.then(estado => estado.held === 0 && estado.pending === 0)', 'Web Lock não liberado após fechamento da primeira aba');
  console.log('Primeira aba encerrada e Web Lock liberado, antes de solicitar nova abertura.');
  await avaliar(segundo, "Array.from(document.querySelectorAll('app-root button')).find(b => b.textContent.trim() === 'Tentar novamente').click()");
  try {
    await esperar(segundo, pronto, 'Nova tentativa após liberação não abriu');
  } catch (erro) {
    console.error('Web Locks após falha: ' + JSON.stringify(await avaliar(segundo, consultarLocks).catch(() => null)));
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
  await esperar(segundo, "!!navigator.serviceWorker.controller", 'Service Worker não assumiu controle');
  console.log('Reload com configuração preservada e PWA controlada.');

  await verificarCache(segundo);
  offline = true;
  await recarregar(segundo);
  await esperar(segundo, pronto, 'Aplicação não abriu offline');
  await verificarCsp(segundo);
  console.log('CSP ativa online e offline: script inline e conexão não autorizada bloqueados.');
  await esperar(segundo, meta, 'Configuração perdida offline');
  await avaliar(segundo, abrirMetas);
  await avaliar(segundo, "(() => { const campo = document.querySelector('app-planejamento-page input[type=range]'); campo.value = '42'; campo.dispatchEvent(new Event('input', { bubbles: true })); campo.dispatchEvent(new Event('change', { bubbles: true })); return true; })()");
  await esperar(segundo, "document.querySelector('app-planejamento-page .cash-resumo-linha strong')?.innerText.includes('42%') && !!document.querySelector('app-planejamento-page .cash-gravacao[data-estado=salvo]')", 'Gravação offline não confirmada');
  assert.equal(await avaliar(segundo, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"), true, 'Gravação offline confirmada não deve bloquear recarga');
  for (let ciclo = 1; ciclo <= 3; ciclo++) {
    await recarregar(segundo);
    try {
      await esperar(segundo, pronto, 'Banco não reabriu offline após reload ' + ciclo);
    } catch (erro) {
      console.error('Web Locks após falha de reabertura offline: ' + JSON.stringify(await avaliar(segundo, consultarLocks).catch(() => null)));
      throw erro;
    }
    await esperar(segundo, "document.querySelector('app-planejamento-page input[type=range]')?.value === '42' && document.querySelector('app-planejamento-page .cash-resumo-linha strong')?.innerText.includes('42%')", 'Gravação offline perdida após reload ' + ciclo);
    const locksOffline = await avaliar(segundo, consultarLocks);
    assert.deepEqual(locksOffline, { held: 1, pending: 0 }, 'Exclusividade divergente após reload offline ' + ciclo);
  }
  console.log('Três reloads offline: banco reaberto, gravação confirmada e lock exclusivo preservado.');
  // O formulário deve rejeitar valores fora do limite antes da gravação.
  // Testar também a falha real de persistência quando a soma exceder o limite.
  await avaliar(segundo, "Array.from(document.querySelectorAll('nav a')).find(a => a.getAttribute('aria-label') === 'Transações').click()");
  await esperar(segundo, "location.pathname === " + JSON.stringify(base + 'transacoes'), 'Menu não navegou para Transações offline');
  await esperar(segundo, "!!document.querySelector('#abrir-transacao')", 'Transações não abriu offline');
  await esperar(segundo, "!!document.querySelector('#abrir-transacao')", 'Formulário de transação indisponível após navegação');
  await avaliar(segundo, "(() => { if (!document.querySelector('#formulario-transacao')) document.querySelector('#abrir-transacao').click(); })()");
  await esperar(segundo, "!!document.querySelector('#formulario-transacao')", 'Formulário de transação não abriu');
  // Seletor compartilhado dentro de diálogo: seleção por ID e retorno de foco.
  const seletorPagamento = 'app-pagamento-select .cash-seletor-gatilho';
  await avaliar(segundo, `document.querySelector('${seletorPagamento}').click()`);
  await esperar(segundo, "!!document.querySelector('app-pagamento-select dialog[open]')", 'Seletor de pagamento não abriu');
  await avaliar(segundo, "document.querySelector('app-pagamento-select button[data-valor=PIX]').click()");
  await esperar(segundo, `document.querySelector('${seletorPagamento}').innerText.includes('Pix') && !document.querySelector('app-pagamento-select dialog[open]')`, 'Seleção não foi aplicada');
  await avaliar(segundo, `document.querySelector('${seletorPagamento}').click()`);
  await esperar(segundo, "document.querySelector('app-pagamento-select button[data-valor=PIX]')?.getAttribute('aria-pressed') === 'true'", 'Seleção não foi preservada');
  await avaliar(segundo, "document.querySelector('app-pagamento-select dialog').dispatchEvent(new Event('cancel', { cancelable: true }))");
  await esperar(segundo, `!document.querySelector('app-pagamento-select dialog[open]') && document.activeElement === document.querySelector('${seletorPagamento}')`, 'Escape não retornou foco ao seletor');
  await avaliar(segundo, `document.querySelector('${seletorPagamento}').click()`);
  await avaliar(segundo, "document.querySelector('app-pagamento-select button[data-valor=DINHEIRO]').click()");
  // Abrir o calendário real e verificar células vazias sem chaves duplicadas.
  await avaliar(segundo, "document.querySelector('app-transacoes-page form app-input-data button[aria-expanded]').click()");
  await esperar(segundo, "!!document.querySelector('app-transacoes-page form app-input-data .grid-cols-7')", 'Calendário não abriu');
  await esperar(segundo, "document.activeElement?.matches('.cash-calendario-dias button[aria-pressed=true]')", 'Calendário não focou a data selecionada');
  await avaliar(segundo, "document.querySelector('app-transacoes-page form app-input-data button[aria-label$=\", selecionar ano\"]').click()");
  await esperar(segundo, "document.activeElement?.matches('.cash-calendario-opcoes button[aria-pressed=true]')", 'Seleção de ano perdeu o foco');
  await avaliar(segundo, 'document.activeElement.click()');
  await esperar(segundo, "document.activeElement?.matches('.cash-calendario-opcoes button[aria-pressed=true]') && document.activeElement.textContent.trim().length === 3", 'Seleção de mês perdeu o foco');
  await avaliar(segundo, "document.querySelector('app-transacoes-page form app-input-data dialog').dispatchEvent(new Event('cancel', { cancelable: true }))");
  await esperar(segundo, "!document.querySelector('app-transacoes-page form app-input-data .grid-cols-7')", 'Calendário não fechou com Escape');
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
  await esperar(segundo, "document.querySelector('app-transacoes-page form app-mensagem-erro')?.innerText.includes('Campo obrigatório')", 'Validação obrigatória não exibida após envio vazio');
  await avaliar(segundo, preencher('999999999999999999'));
  await avaliar(segundo, enviar);
  await esperar(segundo, "document.querySelector('#formulario-transacao')?.innerText.includes('Informe um valor monetário válido dentro do limite permitido')", 'Validação monetária não exibida no formulário');
  await esperar(segundo, "document.querySelector('#formulario-transacao app-input-moeda input')?.value === '999999999999999999'", 'Valor inválido não preservado para correção');
  await esperar(segundo, "document.querySelector('app-transacoes-page input[placeholder]').value === 'Compra fictícia smoke'", 'Formulário perdido após rejeição');
  await esperar(segundo, "document.body.innerText.includes('Nenhuma transação encontrada.')", 'Transação inválida apareceu no histórico');
  await avaliar(segundo, preencher('1234'));
  await avaliar(segundo, enviar);
  await esperar(segundo, "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke')", 'Nova tentativa não gravou');
  await esperar(segundo, "!document.querySelector('#formulario-transacao')", 'Modal não fechou após confirmação');
  await esperar(segundo, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))", 'Transação salva deixou proteção de saída ativa');
  await avaliar(segundo, "document.querySelector('#abrir-transacao').click()");
  await esperar(segundo, "document.querySelector('#descricao-transacao')?.value === ''", 'Formulário não limpou após confirmação');
  // Este valor é válido individualmente, mas somado aos 1234 centavos já
  // persistidos supera o limite global. Exercitar a falha real no Worker.
  await avaliar(segundo, preencher('4503599627370400', 'Compra excedente smoke'));
  await avaliar(segundo, enviar);
  await esperar(segundo, "document.body.innerText.includes('Não foi possível salvar. Tente novamente.')", 'Falha real de persistência não comunicada');
  await esperar(segundo, "document.querySelector('#descricao-transacao')?.value === 'Compra excedente smoke'", 'Rascunho perdido após rollback');
  await avaliar(segundo, "([...document.querySelector('#formulario-transacao').querySelectorAll('button')].find(b => b.textContent.trim() === 'Descartar')).click()");
  await esperar(segundo, "!!document.querySelector('app-dialogo-confirmacao dialog[open]')", 'Confirmação de descarte não abriu após falha de gravação');
  await avaliar(segundo, "document.querySelector('app-dialogo-confirmacao dialog[open] app-botao button').click()");
  await esperar(segundo, "!document.querySelector('#formulario-transacao')", 'Modal não fechou antes do reload');
  await esperar(segundo, "document.body.innerText.includes('Compra fictícia smoke') && !document.body.innerText.includes('Compra excedente smoke')", 'Rollback não preservou exclusivamente a transação confirmada');
  await recarregar(segundo);
  await esperar(segundo, "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke')", 'Transação perdida após reload');

  await avaliar(segundo, "(() => { const excluir = [...document.querySelectorAll('.cash-lista-item button')].find(b => b.textContent.trim() === 'Excluir'); excluir.focus(); excluir.click(); })()");
  const confirmacaoExclusao = 'app-dialogo-confirmacao dialog[open]';
  await esperar(segundo, `document.activeElement === document.querySelector('${confirmacaoExclusao} [data-foco-inicial]')`, 'A confirmação de exclusão precisa iniciar com foco em Cancelar');
  await avaliar(segundo, `document.querySelector('${confirmacaoExclusao}').dispatchEvent(new Event('cancel', { cancelable: true }))`);
  await esperar(segundo, `!document.querySelector('${confirmacaoExclusao}') && document.activeElement.textContent.trim() === 'Excluir' && document.body.innerText.includes('Compra fictícia smoke')`, 'Cancelar a exclusão deve preservar a transação e devolver o foco');
  await avaliar(segundo, "document.querySelector('#abrir-transacao').click()");
  await esperar(segundo, "!!document.querySelector('#descricao-transacao')", 'Cadastro não abriu para validar descarte');
  await avaliar(segundo, "(() => { const campo = document.querySelector('#descricao-transacao'); campo.value = 'Rascunho descartável'; campo.dispatchEvent(new Event('input', { bubbles: true })); [...campo.closest('dialog').querySelectorAll('button')].find(b => b.textContent.trim() === 'Descartar').click(); })()");
  await esperar(segundo, `document.querySelectorAll('dialog[open]').length === 2 && !!document.querySelector('${confirmacaoExclusao}')`, 'A confirmação precisa sobrepor o formulário');
  await avaliar(segundo, `document.querySelector('${confirmacaoExclusao}').dispatchEvent(new Event('cancel', { cancelable: true }))`);
  await esperar(segundo, `!document.querySelector('${confirmacaoExclusao}') && document.querySelector('#descricao-transacao')?.value === 'Rascunho descartável'`, 'Escape deve fechar só a confirmação e preservar o rascunho');
  await avaliar(segundo, "([...document.querySelector('#formulario-transacao').querySelectorAll('button')].find(b => b.textContent.trim() === 'Descartar')).click()");
  await esperar(segundo, `!!document.querySelector('${confirmacaoExclusao}')`, 'Confirmação de descarte não reabriu');
  await avaliar(segundo, `document.querySelector('${confirmacaoExclusao} app-botao button').click()`);
  await esperar(segundo, "!document.querySelector('#formulario-transacao')", 'Descarte confirmado deve fechar o formulário');

  await esperar(segundo, "document.querySelector('app-transacoes-page')?.innerText.includes('12,34')", 'Valor persistido divergente');
  console.log('Validação monetária no formulário, falha real de persistência, rascunho, rollback, nova tentativa e reload aprovados.');
  // Confirma o download real em perfil descartável, sem depender de toast de sucesso.
  const downloads = resolve(perfil, 'downloads-smoke');
  await mkdir(downloads);
  await segundo('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true });
  await avaliar(segundo, "Array.from(document.querySelectorAll('nav a')).find(a => a.getAttribute('aria-label') === 'Configurações').click()");
  await esperar(segundo, "!!document.querySelector('app-configuracoes-page button')", 'Configurações não abriu offline');
  const senhaTeste = 'Senha fictícia exclusiva smoke 27!';
  const preencherSenha = async (id, senha = senhaTeste) => {
    await avaliar(segundo, `(() => {
      const campo = document.getElementById(${JSON.stringify(id)});
      if (!(campo instanceof HTMLInputElement)) throw new Error('Campo de senha ausente');
      campo.value = ${JSON.stringify(senha)};
      campo.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
  };
  const dialogoSenha = "document.querySelector('app-senha-backup dialog[open]')";
  const botaoJornada = (rotulo) => `Array.from((${dialogoSenha}).querySelectorAll('button')).find(b => b.textContent.trim() === ${JSON.stringify(rotulo)})`;
  const clicarJornada = async (rotulo) => {
    const botao = botaoJornada(rotulo);
    await esperar(segundo, '!!' + botao + ' && !' + botao + '.disabled', 'Ação indisponível na jornada: ' + rotulo);
    await avaliar(segundo, botao + '.click()');
  };
  const abrirBackup = "Array.from(document.querySelectorAll('#backup-dados button')).find(b => b.textContent.trim() === 'Criar backup')";
  assert.equal(await avaliar(segundo, "document.querySelector('#senha-backup-manual') === null"), true, 'Senha exposta fora da jornada');
  await avaliar(segundo, abrirBackup + '.focus(); ' + abrirBackup + '.click()');
  await esperar(segundo, '!!' + dialogoSenha, 'Jornada de backup não abriu');
  await preencherSenha('senha-backup-manual', 'senha antiga 12');
  await esperar(segundo, botaoJornada('Continuar') + '?.disabled', 'Senha antiga não deveria criar novo backup');
  await avaliar(segundo, dialogoSenha + ".dispatchEvent(new Event('cancel', { cancelable: true }))");
  await esperar(segundo, '!' + dialogoSenha + ' && document.activeElement === ' + abrirBackup, 'Cancelar senha não fechou ou devolveu foco');
  await avaliar(segundo, abrirBackup + '.click()');
  await esperar(segundo, "document.getElementById('senha-backup-manual')?.value === ''", 'Senha anterior permaneceu após cancelar');
  await preencherSenha('senha-backup-manual');
  await esperar(segundo, "document.querySelectorAll('#senha-backup-manual-requisitos li[data-valido=true]').length === 5 && !" + botaoJornada('Continuar') + '.disabled', 'Requisitos não habilitaram continuação');
  await avaliar(segundo, dialogoSenha + ".querySelector('[aria-label=\"Mostrar senha\"]').click()");
  await esperar(segundo, "document.getElementById('senha-backup-manual').type === 'text'", 'Exibir senha não funcionou');
  await avaliar(segundo, dialogoSenha + ".querySelector('[aria-label=\"Ocultar senha\"]').click()");
  await esperar(segundo, "document.getElementById('senha-backup-manual').type === 'password'", 'Ocultar senha não funcionou');
  for (const largura of [320, 390, 1440]) {
    await segundo('Emulation.setDeviceMetricsOverride', { width: largura, height: 640, deviceScaleFactor: 1, mobile: false });
    await esperar(segundo, `innerWidth === ${largura} && (() => {
      const d = ${dialogoSenha};
      const caixa = d.getBoundingClientRect();
      const acao = d.querySelector('.cash-dialogo-rodape button').getBoundingClientRect();
      return caixa.left >= -1 && caixa.right <= innerWidth + 1 && caixa.top >= -1 && caixa.bottom <= innerHeight + 1 &&
        d.scrollWidth <= d.clientWidth + 1 && acao.bottom <= innerHeight + 1 && acao.height >= 44 &&
        (innerWidth >= 768 || (Math.abs(caixa.width - innerWidth) <= 1 && Math.abs(caixa.height - visualViewport.height) <= 1));
    })()`, 'Jornada fora da área útil: ' + largura);
  }
  await clicarJornada('Continuar');
  await esperar(segundo, "!!document.getElementById('confirmar-senha-backup-manual') && !document.getElementById('senha-backup-manual')", 'Segunda etapa não substituiu a primeira');
  await preencherSenha('confirmar-senha-backup-manual', 'senha antiga 12');
  await esperar(segundo, botaoJornada('Gerar backup criptografado') + '?.disabled', 'Confirmação divergente não bloqueou geração');
  await clicarJornada('Voltar');
  await esperar(segundo, `document.getElementById('senha-backup-manual')?.value === ${JSON.stringify(senhaTeste)}`, 'Voltar perdeu a senha em memória');
  await clicarJornada('Continuar');
  await preencherSenha('confirmar-senha-backup-manual');
  await esperar(segundo, botaoJornada('Gerar backup criptografado') + '?.disabled', 'Geração liberada sem ciência da responsabilidade');
  await avaliar(segundo, dialogoSenha + ".querySelector('input[type=checkbox]').click()");
  for (const largura of [320, 390, 1440]) {
    await segundo('Emulation.setDeviceMetricsOverride', { width: largura, height: 640, deviceScaleFactor: 1, mobile: false });
    await esperar(segundo, `innerWidth === ${largura} && (() => {
      const d = ${dialogoSenha};
      const caixa = d.getBoundingClientRect();
      const acao = d.querySelector('.cash-dialogo-rodape button[type=submit]').getBoundingClientRect();
      return caixa.left >= -1 && caixa.right <= innerWidth + 1 && caixa.bottom <= innerHeight + 1 &&
        d.scrollWidth <= d.clientWidth + 1 && acao.bottom <= innerHeight + 1 && acao.height >= 44;
    })()`, 'Confirmação fora da área útil: ' + largura);
  }
  await segundo('Emulation.clearDeviceMetricsOverride');
  await clicarJornada('Gerar backup criptografado');
  const seletorDownload = 'app-configuracoes-page a[download]';
  await esperar(segundo, `!!document.querySelector('${seletorDownload}')`, 'Backup não preparado');
  await esperar(segundo, "document.getElementById('senha-backup-manual') === null && document.getElementById('confirmar-senha-backup-manual') === null", 'Campos de senha permaneceram após geração');
  const posicao = await avaliar(segundo, `(() => {
    const link = document.querySelector('${seletorDownload}');
    link.scrollIntoView({ block: 'center' });
    const r = link.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  await segundo('Input.dispatchMouseEvent', { type: 'mousePressed', ...posicao, button: 'left', clickCount: 1 });
  await segundo('Input.dispatchMouseEvent', { type: 'mouseReleased', ...posicao, button: 'left', clickCount: 1 });
  await esperar(segundo, "document.querySelector('app-configuracoes-page').innerText.includes('Download solicitado:')", 'Download não solicitado pela interface');
  const nomeEsperado = await avaliar(segundo, `document.querySelector('${seletorDownload}').download`);
  assert.ok(nomeEsperado.startsWith('csharp-cash-') && nomeEsperado.endsWith('.cashbackup'));
  let nome;
  const limiteDownload = Date.now() + 30000;
  while (!nome && Date.now() < limiteDownload) {
    nome = (await readdir(downloads)).find((arquivo) => arquivo === nomeEsperado);
    if (!nome) await aguardar(200);
  }
  assert.ok(nome, 'Arquivo .cashbackup não baixado pelo Chrome. Encontrados: ' + (await readdir(downloads)).join(', '));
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
    assert.equal(copia.prepare('SELECT meta_economia_porcentagem FROM configuracoes').get().meta_economia_porcentagem, 42);
    const transacao = copia.prepare('SELECT descricao, valor_centavos FROM transacoes').get();
    assert.equal(transacao.descricao, 'Compra fictícia smoke');
    assert.equal(transacao.valor_centavos, 1234);
  } finally {
    copia.close();
  }
  await clicarJornada('Concluir');
  await esperar(segundo, '!' + dialogoSenha + ' && document.activeElement === ' + abrirBackup, 'Conclusão não fechou a jornada ou devolveu foco');
  console.log('Jornada de senha, backup criptografado offline, decriptação independente e SQLite nativo aprovados.');

  // O seletor é simulado; o handle de pasta OPFS, escrita e IndexedDB são reais.
  const clicarDestino = async (rotulo) => avaliar(segundo, `(() => {
    const botao = [...document.querySelectorAll('app-destino-backup button')]
      .find(b => b.textContent.trim() === ${JSON.stringify(rotulo)});
    if (!botao || botao.disabled) throw new Error('Ação indisponível: ' + ${JSON.stringify(rotulo)});
    botao.click();
    return true;
  })()`);
  const esperarDestino = (texto) => esperar(segundo,
    `document.querySelector('app-destino-backup')?.innerText.includes(${JSON.stringify(texto)})`, texto);
  const contarCopias = () => avaliar(segundo, `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke');
    let total = 0;
    for await (const arquivo of pasta.values()) if (arquivo.name.endsWith('.cashbackup')) total++;
    return total;
  })()`);
  await esperarDestino('Nenhuma pasta vinculada.');
  await esperar(segundo, "Array.from(document.querySelectorAll('app-destino-backup button')).some(b => b.textContent.trim() === 'Escolher pasta' && !b.disabled)", 'Seletor indisponível');
  await avaliar(segundo, "window.showDirectoryPicker = async () => { throw new DOMException('Cancelado', 'AbortError'); }");
  await clicarDestino('Escolher pasta');
  await esperarDestino('Seleção cancelada.');
  await avaliar(segundo, `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke', { create: true });
    window.showDirectoryPicker = async () => pasta;
    return true;
  })()`);
  await clicarDestino('Escolher pasta');
  await esperarDestino('Pasta vinculada.');
  await esperarDestino('Acesso autorizado');
  await clicarDestino('Configurar proteção');
  await esperar(segundo, "!!document.getElementById('senha-backup-automatico')", 'Configuração da proteção não abriu');
  await preencherSenha('senha-backup-automatico');
  await clicarJornada('Continuar');
  await esperar(segundo, "!!document.getElementById('confirmar-senha-backup-automatico')", 'Confirmação automática indisponível');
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
  await esperar(segundo, "!!document.getElementById('senha-backup-automatico') && !document.getElementById('confirmar-senha-backup-automatico')", 'Desbloqueio deve pedir somente a senha original');
  await preencherSenha('senha-backup-automatico');
  await clicarJornada('Desbloquear backup');
  await clicarJornada('Concluir');
  await esperar(segundo, '!' + dialogoSenha, 'Desbloqueio não fechou');
  await esperarDestino('Proteção criptográfica desbloqueada');
  await esperar(segundo, "Array.from(document.querySelectorAll('app-destino-backup button')).some(b => b.textContent.trim() === 'Verificar backup agora' && !b.disabled)", 'Backup não encerrou');
  await clicarDestino('Verificar backup agora');
  await esperarDestino('O backup já está atualizado.');
  assert.equal(await contarCopias(), 1, 'Backup duplicado sem alterações.');
  const redefinirBackup = "Array.from(document.querySelectorAll('app-destino-backup button')).find(b => b.textContent.trim() === 'Esqueci a senha de recuperação')";
  const dialogoRedefinicao = "document.querySelector('app-destino-backup app-dialogo-adaptativo dialog[open]')";
  await avaliar(segundo, redefinirBackup + '.focus(); ' + redefinirBackup + '.click()');
  await esperar(segundo, '!!' + dialogoRedefinicao, 'Diálogo de redefinição não abriu');
  assert.ok(await avaliar(segundo, dialogoRedefinicao + ".querySelector('app-botao button').disabled"), 'Redefinição permitida sem confirmação');
  await avaliar(segundo, dialogoRedefinicao + ".querySelector('input[type=checkbox]').click()");
  await esperar(segundo, '!' + dialogoRedefinicao + ".querySelector('app-botao button').disabled", 'Confirmação não habilitou redefinição');
  await avaliar(segundo, dialogoRedefinicao + ".dispatchEvent(new Event('cancel', { cancelable: true }))");
  await esperar(segundo, '!' + dialogoRedefinicao + ' && document.activeElement === ' + redefinirBackup, 'Cancelar redefinição não devolveu o foco');
  await clicarDestino('Esqueci a senha de recuperação');
  await esperar(segundo, dialogoRedefinicao + "?.querySelector('app-botao button').disabled && !" + dialogoRedefinicao + ".querySelector('input[type=checkbox]').checked", 'Confirmação antiga foi mantida');
  await avaliar(segundo, dialogoRedefinicao + ".dispatchEvent(new Event('cancel', { cancelable: true }))");
  await esperar(segundo, '!' + dialogoRedefinicao, 'Redefinição não fechou');
  assert.equal(await contarCopias(), 1, 'Cancelar redefinição alterou arquivos');
  await esperarDestino('Proteção criptográfica desbloqueada');
  const conteudo = await avaliar(segundo, `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke');
    for await (const entrada of pasta.values()) {
      if (entrada.kind !== 'file' || !entrada.name.endsWith('.cashbackup')) continue;
      const bytes = new Uint8Array(await (await entrada.getFile()).arrayBuffer());
      return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
    }
    throw new Error('Cópia ausente');
  })()`);
  const caminhoExterno = resolve(downloads, 'destino-verificado.db');
  await writeFile(caminhoExterno, decifrar(Buffer.from(conteudo, 'base64')));
  const externo = new DatabaseSync(caminhoExterno, { readOnly: true });
  try {
    assert.equal(externo.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(externo.prepare('SELECT valor_centavos FROM transacoes').get().valor_centavos, 1234);
  } finally {
    externo.close();
  }

  // Revogação simulada no protótipo do handle; a aplicação não deve alterar a pasta.
  await avaliar(segundo, `(async () => {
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
  })()`);
  await esperarDestino('Automático — Sem permissão');
  await esperarDestino('Autorize novamente a pasta');
  assert.equal(await contarCopias(), 1, 'Pasta alterada após revogação.');
  await recarregar(segundo);
  await esperarDestino('destino-ui-smoke');
  await esperar(segundo, "Array.from(document.querySelectorAll('app-destino-backup button')).some(b => b.textContent.trim() === 'Desvincular pasta' && !b.disabled)", 'Pasta indisponível');
  await clicarDestino('Desvincular pasta');
  await esperarDestino('Pasta desvinculada.');
  assert.equal(await contarCopias(), 1, 'Desvinculação apagou cópia.');
  await recarregar(segundo);
  await esperarDestino('Nenhuma pasta vinculada.');
  await avaliar(segundo, `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke');
    window.showDirectoryPicker = async () => pasta;
    return true;
  })()`);
  await clicarDestino('Escolher pasta');
  await esperarDestino('Pasta vinculada.');
  await esperar(segundo, redefinirBackup + ' && !' + redefinirBackup + '.disabled', 'Redefinição indisponível após vincular pasta');
  await clicarDestino('Esqueci a senha de recuperação');
  await esperar(segundo, '!!' + dialogoRedefinicao, 'Redefinição não abriu para confirmação');
  await avaliar(segundo, dialogoRedefinicao + ".querySelector('input[type=checkbox]').click()");
  await esperar(segundo, '!' + dialogoRedefinicao + ".querySelector('app-botao button').disabled", 'Redefinição não habilitou');
  await clicarDestino('Redefinir proteção');
  await esperar(segundo, '!' + dialogoRedefinicao, 'Redefinição não concluiu');
  await esperarDestino('Proteção redefinida.');
  await esperarDestino('Nenhuma pasta vinculada.');
  assert.equal(await contarCopias(), 1, 'Redefinição apagou ou criou cópia');
  const conteudoAposRedefinir = await avaliar(segundo, `(async () => {
    const raiz = await navigator.storage.getDirectory();
    const pasta = await raiz.getDirectoryHandle('destino-ui-smoke');
    for await (const entrada of pasta.values()) {
      if (entrada.kind !== 'file' || !entrada.name.endsWith('.cashbackup')) continue;
      return btoa(Array.from(new Uint8Array(await (await entrada.getFile()).arrayBuffer()), byte => String.fromCharCode(byte)).join(''));
    }
    throw new Error('Cópia ausente após redefinição');
  })()`);
  assert.equal(conteudoAposRedefinir, conteudo, 'Redefinição alterou os bytes da cópia antiga');
  console.log('Pasta vinculada, criptografia, desbloqueio, deduplicação, revogação, desvinculação e redefinição com arquivos intactos aprovados (seletor simulado/handle OPFS real).');

  // Restauração real de arquivo baixado, sem modificar os dados da origem fora da UI.
  const navegar = (rotulo) => avaliar(segundo, `Array.from(document.querySelectorAll('nav a')).find(a => a.getAttribute('aria-label') === ${JSON.stringify(rotulo)}).click()`);
  await navegar('Planejamento');
  await esperar(segundo, pronto, 'Planejamento não abriu antes de restaurar');
  await avaliar(segundo, abrirMetas);
  await avaliar(segundo, "(() => { const campo = document.querySelector('app-planejamento-page input[type=range]'); campo.value = '58'; campo.dispatchEvent(new Event('input', { bubbles: true })); campo.dispatchEvent(new Event('change', { bubbles: true })); return true; })()");
  await esperar(segundo, "document.querySelector('app-planejamento-page')?.innerText.includes('58%')", 'Mudança anterior à restauração não gravada');
  // Cria uma conquista fictícia exclusivamente pela interface, depois do backup.
  for (const [id, valor] of [['objetivoFinanceiro', '10000'], ['dinheiroGuardadoAtual', '10000']]) {
    await avaliar(segundo, `(() => { const campo = document.querySelector('app-planejamento-page input#${id}'); if (!(campo instanceof HTMLInputElement)) throw new Error('Campo monetário ausente: ${id}'); campo.value = '${valor}'; campo.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await esperar(segundo, "document.querySelector('.cash-gravacao')?.getAttribute('data-estado') === 'salvo'", 'Planejamento não confirmou gravação');
  }
  await esperar(segundo, "document.querySelector('app-planejamento-page progress')?.value === 100", 'Objetivo fictício não foi gravado integralmente');
  const abrirCentral = async () => {
    await avaliar(segundo, "document.querySelector('.cash-notificacoes-abrir').click()");
    await esperar(segundo, "document.querySelector('.cash-central').open", 'Central indisponível');
  };
  const fecharCentral = () => avaliar(segundo, "document.querySelector('.cash-central .cash-busca-cabecalho button').click()");
  const conquista = "Array.from(document.querySelectorAll('.cash-central article')).find(a => a.textContent.includes('Você alcançou seu objetivo!'))";
  await abrirCentral();
  await esperar(segundo, conquista + "?.textContent.includes('Nova · Situação ativa')", 'Conquista não apareceu');
  await esperar(segundo, "JSON.parse(localStorage.getItem('csharp-cash-notificacoes-v2') || '[]').some(r => r.categoria === 'planejamento' && r.ativa)", 'Metadados da conquista não foram gravados');
  assert.ok(await avaliar(segundo, `(async () => {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('objetivo-alcancado'));
    const chave = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
    return JSON.parse(localStorage.getItem('csharp-cash-notificacoes-v2') || '[]').some(r => r.chave === chave && r.categoria === 'planejamento') && localStorage.getItem('csharp-cash-notificacoes-v1') === null;
  })()`), 'Metadados do objetivo devem usar uma chave independente do valor');
  await avaliar(segundo, conquista + ".querySelectorAll('button')[1].click()");
  await esperar(segundo, conquista + "?.textContent.includes('Lida · Situação ativa')", 'Leitura alterou a condição ou não foi registrada');
  await fecharCentral();
  await recarregar(segundo);
  await esperar(segundo, pronto, 'Planejamento não reabriu');
  await abrirCentral();
  await esperar(segundo, conquista + "?.textContent.includes('Lida · Situação ativa')", 'Leitura não persistiu após reload');
  await fecharCentral();
  await navegar('Configurações');
  await esperar(segundo, "!!document.querySelector('#arquivo-restauracao')", 'Restauração indisponível');
  await avaliar(segundo, "document.querySelector('.cash-configuracoes-abas a[href$=\"#restaurar-dados\"]').click()");
  await esperar(segundo, `location.pathname === ${JSON.stringify(base + 'configuracoes')} && location.hash === '#restaurar-dados' && !!document.querySelector('#arquivo-restauracao')`, 'Atalho de restauração saiu de Configurações');
  const selecionarArquivo = async (caminho, senha = senhaTeste) => {
    const documento = await segundo('DOM.getDocument', { depth: 0 });
    const campo = await segundo('DOM.querySelector', { nodeId: documento.root.nodeId, selector: '#arquivo-restauracao' });
    assert.ok(campo.nodeId, 'Campo de restauração ausente');
    await segundo('DOM.setFileInputFiles', { nodeId: campo.nodeId, files: [caminho] });
    if (caminho.endsWith('.cashbackup')) {
      await esperar(segundo, "!!document.querySelector('#senha-restauracao')", 'Senha de restauração indisponível');
      await preencherSenha('senha-restauracao', senha);
    }
    await esperar(segundo, "!!document.querySelector('#restaurar-dados input[type=checkbox]')", 'Confirmação ausente');
    await avaliar(segundo, "(() => { const campo = document.querySelector('#restaurar-dados input[type=checkbox]'); if (!campo.checked) campo.click(); })()");
    await esperar(segundo, "Array.from(document.querySelectorAll('app-configuracoes-page button')).some(b => b.textContent.trim() === 'Restaurar backup' && !b.disabled)", 'Botão restaurar indisponível');
    await avaliar(segundo, "Array.from(document.querySelectorAll('app-configuracoes-page button')).find(b => b.textContent.trim() === 'Restaurar backup').click()");
  };
  const invalido = resolve(downloads, 'invalido.db');
  await writeFile(invalido, Buffer.alloc(128));
  await selecionarArquivo(invalido);
  await esperar(segundo, "document.querySelector('app-configuracoes-page')?.innerText.includes('não é um banco SQLite')", 'Arquivo inválido não rejeitado');
  await abrirCentral();
  await esperar(segundo, conquista + "?.textContent.includes('Lida · Situação ativa')", 'Restauração inválida alterou notificações');
  await fecharCentral();
  await navegar('Planejamento');
  await esperar(segundo, "document.querySelector('app-planejamento-page input[type=range]')?.value === '58'", 'Restauração inválida alterou dados');
  await navegar('Configurações');
  await esperar(segundo, "!!document.querySelector('.cash-configuracoes-abas')", 'Ajustes indisponível');
  await avaliar(segundo, "document.querySelector('.cash-configuracoes-abas a[href$=restaurar-dados]').click()");
  await esperar(segundo, "document.querySelector('#arquivo-restauracao')?.checkVisibility()", 'Restauração indisponível');
  await selecionarArquivo(resolve(downloads, nomeEsperado), 'senha ficticia errada');
  await esperar(segundo, "document.querySelector('app-configuracoes-page')?.innerText.includes('Senha incorreta ou backup danificado')", 'Senha incorreta não rejeitada');
  await preencherSenha('senha-restauracao');
  await avaliar(segundo, "Array.from(document.querySelectorAll('#restaurar-dados button')).find(b => b.textContent.trim() === 'Restaurar backup').click()");
  await esperar(segundo, "document.querySelector('app-configuracoes-page')?.innerText.includes('Banco restaurado. Cópia de segurança:')", 'Restauração não confirmada');
  await esperar(segundo, "!JSON.parse(localStorage.getItem('csharp-cash-notificacoes-v2') || '[]').some(r => r.categoria === 'planejamento')", 'Metadados da base anterior sobreviveram à restauração');
  await abrirCentral();
  await esperar(segundo, "!(" + conquista + ")", 'Conquista da base anterior permaneceu visível');
  await fecharCentral();
  await avaliar(segundo, "Array.from(document.querySelectorAll('app-copias-seguranca button')).find(b => b.textContent.trim() === 'Consultar cópias').click()");
  await esperar(segundo, "document.querySelector('app-copias-seguranca')?.innerText.includes('seguranca-')", 'Cópia anterior indisponível');
  await avaliar(segundo, "Array.from(document.querySelectorAll('app-copias-seguranca button')).find(b => b.textContent.trim() === 'Preparar download').click()");
  await esperar(segundo, "!!document.getElementById('senha-copia-local')", 'Exportação não abriu jornada');
  await preencherSenha('senha-copia-local');
  await clicarJornada('Continuar');
  await esperar(segundo, "!!document.getElementById('confirmar-senha-copia-local')", 'Confirmação da cópia indisponível');
  await preencherSenha('confirmar-senha-copia-local');
  await avaliar(segundo, dialogoSenha + ".querySelector('input[type=checkbox]').click()");
  await clicarJornada('Gerar cópia criptografada');
  await esperar(segundo, "document.querySelector('app-copias-seguranca a[download]')?.download.endsWith('.cashbackup')", 'Download da cópia criptografada indisponível');
  await clicarJornada('Concluir');
  await esperar(segundo, '!' + dialogoSenha, 'Exportação não encerrou');
  await navegar('Planejamento');
  await esperar(segundo, "document.querySelector('app-planejamento-page input[type=range]')?.value === '42'", 'Signals não reidratados');
  await recarregar(segundo);
  await esperar(segundo, "document.querySelector('app-planejamento-page input[type=range]')?.value === '42'", 'Restauração não persistiu após reload');
  assert.ok(await avaliar(segundo, "!JSON.parse(localStorage.getItem('csharp-cash-notificacoes-v2') || '[]').some(r => r.categoria === 'planejamento')"), 'Notificações antigas reapareceram após reload');
  console.log('Notificações: leitura persistente, restauração inválida preserva leitura e restauração válida isola metadados.');
  console.log('Restauração inválida preservou dados; arquivo válido recuperou estado e cópia anterior, inclusive após reload.');
  // Verifica renderização dos gráficos deferidos, ainda sem acesso à rede.
  await navegar('Dashboard');
  await esperar(segundo, "!!document.querySelector('app-dashboard-page')", 'Dashboard não abriu');
  await esperar(segundo, "document.querySelector('[data-dashboard-modo=lista]').getAttribute('aria-pressed') === 'true' && !!document.querySelector('.cash-recentes') && !document.querySelector('.cash-dashboard-analise')", 'Início não abriu nas movimentações');
  const resumoAntesDaTroca = await avaliar(segundo, "document.querySelector('[data-indicador=despesas]').textContent.trim()");
  await avaliar(segundo, "document.querySelector('[data-dashboard-modo=analise]').click()");
  await esperar(segundo, "document.querySelector('[data-dashboard-modo=analise]').getAttribute('aria-pressed') === 'true' && !document.querySelector('.cash-dashboard-lista')", 'Análise não substituiu a lista');
  const graficos = [
    'app-grafico-fluxo-diario-apex',
    'app-top-categorias-apex',
    'app-grafico-donut-apex',
    'app-grafico-saldo-acumulado-apex',
  ];
  for (const seletor of graficos) {
    await esperar(segundo, `(() => {
      const elemento = document.querySelector('${seletor}');
      if (elemento) {
        elemento.scrollIntoView({ block: 'center' });
        return !!elemento.querySelector('.apexcharts-svg');
      }
      document.querySelector('[data-grafico-pendente="${seletor}"]')?.scrollIntoView({ block: 'center' });
      return false;
    })()`, 'Gráfico não renderizou: ' + seletor);
  }
  assert.equal(await avaliar(segundo, "document.querySelectorAll('app-dashboard-page .apexcharts-svg').length"), 4);
  assert.equal(await avaliar(segundo, "document.querySelectorAll('app-grafico-apex [role=alert]').length"), 0);
  assert.equal(await avaliar(segundo, "document.querySelector('[data-indicador=despesas]').textContent.trim()"), resumoAntesDaTroca);
  await avaliar(segundo, "document.querySelector('[data-dashboard-modo=lista]').click()");
  await esperar(segundo, "!!document.querySelector('.cash-recentes') && !document.querySelector('.cash-dashboard-analise')", 'Movimentações não substituíram a análise');
  console.log('Quatro gráficos reais renderizados offline.');
  // Busca global: teclado, sinônimos, foco e navegação offline.
  await segundo('Page.bringToFront');
  await avaliar(segundo, "document.querySelector('.cash-marca-link').focus()");
  await avaliar(segundo, "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }))");
  await esperar(segundo, "document.querySelector('#cash-busca').matches(':popover-open') && !document.querySelector(':modal') && document.activeElement.id === 'cash-busca-campo'", 'Busca global não abriu com foco');
  const selecaoInicial = await avaliar(segundo, "document.activeElement.getAttribute('aria-activedescendant')");
  await avaliar(segundo, "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))");
  assert.notEqual(await avaliar(segundo, "document.activeElement.getAttribute('aria-activedescendant')"), selecaoInicial);
  await avaliar(segundo, `(() => { const campo = document.querySelector('#cash-busca-campo');
    campo.value = 'sem resultado xyz';
    campo.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await esperar(segundo, "!!document.querySelector('#cash-busca [role=status]')", 'Busca vazia sem mensagem');
  await avaliar(segundo, "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))");
  assert.equal(await avaliar(segundo, "document.querySelector('#cash-busca').matches(':popover-open')"), true);
  await segundo('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await segundo('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await esperar(segundo, "document.activeElement.matches('.cash-marca-link') && !document.querySelector('#cash-busca').matches(':popover-open')", 'Busca não restaurou foco');
  await avaliar(segundo, "document.querySelector('.cash-busca-abrir').focus(); document.querySelector('.cash-busca-abrir').click()");
  await esperar(segundo, "document.activeElement.id === 'cash-busca-campo'", 'Lupa não focou a busca');
  const pontoMarca = await avaliar(segundo, `(() => {
    const r = document.querySelector('.cash-marca-link').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await segundo('Input.dispatchMouseEvent', { type, ...pontoMarca, button: 'left', clickCount: 1 });
  }
  await esperar(segundo, "document.activeElement.matches('.cash-marca-link') && !document.querySelector('#cash-busca').matches(':popover-open')", 'Clique externo não fechou a busca ou perdeu foco');
  await avaliar(segundo, "document.querySelector('.cash-busca-abrir').click()");
  await esperar(segundo, "document.activeElement.id === 'cash-busca-campo'", 'Lupa não reabriu a busca');
  await avaliar(segundo, "(() => { const campo = document.querySelector('#cash-busca-campo'); campo.value = 'cartao'; campo.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await esperar(segundo, "document.querySelectorAll('#cash-busca [data-destino]').length === 1 && document.querySelector('#cash-busca [data-destino]').textContent.includes('Carteira')", 'Busca sem acento não encontrou Carteira');
  await avaliar(segundo, "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))");
  await esperar(segundo, "!!document.querySelector('app-carteira-page') && !document.querySelector('#cash-busca').matches(':popover-open')", 'Busca não navegou para Carteira');
  await avaliar(segundo, "document.querySelector('.cash-notificacoes-abrir').focus()");
  await avaliar(segundo, "document.activeElement.click()");
  await esperar(segundo, "document.querySelector('.cash-central').open", 'Central não abriu offline');
  await avaliar(segundo, "document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true, cancelable: true }))");
  assert.equal(await avaliar(segundo, "document.querySelector('#cash-busca').matches(':popover-open')"), false);
  assert.equal(await avaliar(segundo, "document.querySelectorAll('.cash-central details').length"), 0, 'Central não deve expandir accordions');
  await clicarFundoDialogo(segundo, "document.querySelector('.cash-central[open]')");
  await esperar(segundo, "document.activeElement.classList.contains('cash-notificacoes-abrir')", 'Central não restaurou foco');
  await avaliar(segundo, "document.querySelector('.cash-notificacoes-abrir').click()");
  await esperar(segundo, "document.querySelector('.cash-central').open", 'Central não reabriu');
  await avaliar(segundo, `document.querySelector('.cash-central a[href$="#notificacoes"]').click()`);
  const preferencia = '#notificacoes input[type=checkbox]';
  const preferenciaConsulta = `document.querySelector(${JSON.stringify(preferencia)})`;
  await esperar(segundo, `location.hash === '#notificacoes' && document.querySelector('#notificacoes')?.checkVisibility() && !!${preferenciaConsulta} && !document.querySelector('.cash-central').open`, 'Atalho não abriu preferências offline');
  const preferenciaInicial = await avaliar(segundo, preferenciaConsulta + '.checked');
  await avaliar(segundo, preferenciaConsulta + '.click()');
  await esperar(segundo, preferenciaConsulta + '.checked === ' + !preferenciaInicial, 'Preferência não alterada');
  await recarregar(segundo);
  await esperar(segundo, "document.querySelector('#notificacoes')?.checkVisibility() && " + preferenciaConsulta + '?.checked === ' + !preferenciaInicial, 'Preferência não persistiu');
  await avaliar(segundo, preferenciaConsulta + '.click()');
  await esperar(segundo, preferenciaConsulta + '.checked === ' + preferenciaInicial, 'Preferência original não restaurada');
  await navegar('Dashboard');
  await esperar(segundo, "!!document.querySelector('app-dashboard-page')", 'Dashboard não reabriu após busca');
  console.log('Busca global e central: navegação offline, preferência persistente e retorno de foco.');

  const abrirGasto = "Array.from(document.querySelectorAll('app-dashboard-page button')).find(b => b.textContent.trim() === 'Novo gasto')";
  await segundo('Emulation.setDeviceMetricsOverride', { width: 390, height: 640, deviceScaleFactor: 1, mobile: false });
  await esperar(segundo, 'innerWidth === 390', 'Viewport do Dashboard não aplicado');
  await avaliar(segundo, abrirGasto + '.focus()');
  await avaliar(segundo, abrirGasto + '.click()');
  await esperar(segundo, "!!document.querySelector('app-novo-gasto-modal dialog[open]')", 'Modal de gasto não abriu');
  await esperar(segundo, "document.activeElement?.getAttribute('formControlName') === 'descricao'", 'Foco inicial do modal incorreto');
  await esperar(segundo, "(() => { const r = document.querySelector('app-novo-gasto-modal dialog[open]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; })()", 'Modal excedeu a tela após animação');
  await avaliar(segundo, "document.querySelector('app-novo-gasto-modal dialog').dispatchEvent(new Event('cancel', { cancelable: true }))");
  await esperar(segundo, "!document.querySelector('app-novo-gasto-modal dialog[open]')", 'Escape não fechou modal');
  await esperar(segundo, abrirGasto + ' === document.activeElement', 'Foco não retornou ao botão');
  await segundo('Emulation.clearDeviceMetricsOverride');
  console.log('Modal de novo gasto: viewport pequeno, foco inicial, Escape e restauração de foco.');

  // O salto de acessibilidade deve preservar a rota e mover o foco ao conteúdo.
  await avaliar(segundo, "document.querySelector('.cash-pular').focus()");
  const rotaAntesDoSalto = await avaliar(segundo, 'location.href');
  await avaliar(segundo, "document.querySelector('.cash-pular').click()");
  await esperar(segundo, "document.activeElement?.id === 'conteudo-principal'", 'Salto para conteúdo não moveu o foco');
  assert.equal(await avaliar(segundo, 'location.href'), rotaAntesDoSalto, 'Salto alterou a rota');

  // Calendário com foco restaurado e estado expandido, em largura reduzida.
  await navegar('Transações');
  await segundo('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false });
  await esperar(segundo, "!!document.querySelector('#abrir-transacao')", 'Formulário de transação indisponível após navegação');
  await avaliar(segundo, "(() => { if (!document.querySelector('#formulario-transacao')) document.querySelector('#abrir-transacao').click(); })()");
  await esperar(segundo, "!!document.querySelector('#formulario-transacao')", 'Formulário de transação não abriu');
  const gatilhoData = "document.querySelector('app-transacoes-page form app-input-data button[aria-expanded]')";
  await esperar(segundo, '!!' + gatilhoData, 'Gatilho de data indisponível');
  assert.ok(await avaliar(segundo, `(() => {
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
  })()`), 'Rótulo, descrição ou atalho do controle financeiro indisponível');
  await avaliar(segundo, gatilhoData + '.focus()');
  await avaliar(segundo, gatilhoData + '.click()');
  await esperar(segundo, gatilhoData + ".getAttribute('aria-expanded') === 'true'", 'Calendário não anunciou abertura');
  const painelData = "document.querySelector('app-transacoes-page form app-input-data [role=group]')";
  await esperar(segundo, '!!' + painelData, 'Painel do calendário indisponível');
  assert.ok(await avaliar(segundo, "(() => { const r = " + painelData + ".getBoundingClientRect(); return r.left >= 0 && r.right <= document.documentElement.clientWidth + 1; })()"), 'Calendário aberto excedeu largura');
  await avaliar(segundo, painelData + ".querySelector('button').focus()");
  await avaliar(segundo, "document.querySelector('app-transacoes-page form app-input-data dialog').dispatchEvent(new Event('cancel', { cancelable: true }))");
  await esperar(segundo, gatilhoData + " === document.activeElement && " + gatilhoData + ".getAttribute('aria-expanded') === 'false'", 'Calendário não restaurou foco');
  await segundo('Emulation.clearDeviceMetricsOverride');
  console.log('Calendário: painel em 320px, estado expandido, Escape e retorno de foco.');

  await navegar('Dashboard');
  await esperar(segundo, "!!document.querySelector('[data-dashboard-modo=analise]')", 'Modos do resumo indisponíveis');
  await avaliar(segundo, "document.querySelector('[data-dashboard-modo=analise]').click()");
  await esperar(segundo, "!!document.querySelector('.cash-dashboard-analise a[href*=indicadores]')", 'Atalho de indicadores indisponível');
  await avaliar(segundo, "document.querySelector('.cash-dashboard-analise a[href*=indicadores]').click()");
  await esperar(segundo, "new URLSearchParams(location.search).get('visao') === 'indicadores' && !document.querySelector('.cash-dashboard-modos')", 'Indicadores não abriram em vista separada');
  await esperar(segundo, "document.querySelector('app-objetivo-economia-card')?.innerText.includes('Defina um objetivo financeiro')", 'Estado sem objetivo incorreto');

  // Simula somente o evento do navegador; não instala aplicativo no sistema.
  await navegar('Configurações');
  await esperar(segundo, "!!document.querySelector('.cash-configuracoes-abas')", 'Ajustes indisponível');
  await avaliar(segundo, "document.querySelector('.cash-configuracoes-abas a[href$=sobre]').click()");
  await esperar(segundo, "document.querySelector('app-configuracoes-page')?.innerText.includes('Instalar o C#ASH')", 'Orientação de instalação ausente');
  await avaliar(segundo, `(() => {
    const evento = new Event('beforeinstallprompt', { cancelable: true });
    Object.defineProperties(evento, {
      prompt: { value: async () => {} },
      userChoice: { value: Promise.resolve({ outcome: 'dismissed' }) },
    });
    window.dispatchEvent(evento);
    return evento.defaultPrevented;
  })()`);
  const botaoInstalar = "Array.from(document.querySelectorAll('app-configuracoes-page button')).find(b => b.textContent.trim() === 'Instalar aplicativo')";
  await esperar(segundo, '!!(' + botaoInstalar + ')', 'Instalação disponível não exibida');
  await avaliar(segundo, '(' + botaoInstalar + ').click()');
  await esperar(segundo, "document.querySelector('app-configuracoes-page')?.innerText.includes('Instalação cancelada')", 'Cancelamento de instalação não comunicado');
  assert.equal(await avaliar(segundo, '!!(' + botaoInstalar + ')'), false, 'Evento de instalação reutilizado');
  await avaliar(segundo, "window.dispatchEvent(new Event('appinstalled'))");
  await esperar(segundo, "document.querySelector('app-configuracoes-page')?.innerText.includes('Aplicação instalada ou aberta em modo aplicativo')", 'Estado de instalação não comunicado');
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
    width, height: 900, deviceScaleFactor: 1, mobile: false,
  }));
  viewports.push({ width: 844, height: 390, deviceScaleFactor: 1, mobile: true, screenOrientation: { type: 'landscapePrimary', angle: 90 } });
  for (const [rotulo, seletor] of rotas) {
    await navegar(rotulo);
    await esperar(segundo, '!!document.querySelector(' + JSON.stringify(seletor) + ')', 'Rota indisponível: ' + rotulo);
    await esperar(segundo, "(() => { const marca = document.querySelector('app-header svg.cash-marca'); return !!marca && marca.querySelector('text')?.textContent.trim() === 'C#' && !!marca.querySelector('rect') && marca.getBoundingClientRect().width > 0; })()", 'Marca não renderizada offline: ' + rotulo);
    for (const viewport of viewports) {
      const largura = viewport.width;
      await segundo('Emulation.setDeviceMetricsOverride', viewport);
      await esperar(segundo, 'innerWidth === ' + largura, 'Viewport não aplicado');
      await avaliar(segundo, 'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))');
      await esperar(segundo, `(() => { const graficos = document.querySelectorAll('app-grafico-apex .apexcharts-canvas'); return Array.from(graficos).every(g => g.getBoundingClientRect().width <= g.parentElement.clientWidth + 2); })()`, 'Gráficos não ajustaram à largura: ' + rotulo + ' / ' + largura);
      const medida = await avaliar(segundo, "(() => ({ viewport: document.documentElement.clientWidth, documento: document.documentElement.scrollWidth, ativo: document.querySelector('nav a[aria-current=page]')?.getAttribute('aria-label'), titulo: document.querySelector('main h1')?.textContent.trim(), logo: document.querySelector('app-header svg.cash-marca')?.getBoundingClientRect().width, alturaLogo: document.querySelector('app-header svg.cash-marca')?.getBoundingClientRect().height }))()");
      assert.equal(medida.ativo, rotulo, 'Rota ativa incorreta');
      assert.ok(medida.titulo, 'Título principal ausente: ' + rotulo);
      assert.equal(await avaliar(segundo, "document.querySelectorAll('main app-cabecalho-pagina h1').length"), 1, 'Cabeçalho compartilhado ausente ou duplicado: ' + rotulo);
      assert.ok(medida.logo >= 36 && medida.alturaLogo >= 36, 'Marca não renderizada nas dimensões esperadas: ' + JSON.stringify(medida));
      if (medida.documento > medida.viewport + 1) {
        const excedentes = await avaliar(segundo, "Array.from(document.querySelectorAll('body *')).map(e => ({ tag: e.tagName, classe: String(e.getAttribute('class') || '').slice(0, 150), direita: Math.round(e.getBoundingClientRect().right), largura: Math.round(e.getBoundingClientRect().width), larguraInterna: e.clientWidth, larguraConteudo: e.scrollWidth })).filter(e => e.largura > 0 && (e.direita > document.documentElement.clientWidth + 1 || e.larguraConteudo > e.larguraInterna + 1)).sort((a,b) => b.direita-a.direita).slice(0,15)");
        console.error('Elementos excedentes: ' + JSON.stringify(excedentes));
      }
      assert.ok(medida.documento <= medida.viewport + 1, 'Overflow em ' + rotulo + ' / ' + largura + 'px: ' + JSON.stringify(medida));
      console.log('UI_RESPONSIVA_OK: ' + rotulo + ' / ' + largura + 'px');
    }
  }
  await segundo('Emulation.clearDeviceMetricsOverride');
  console.log(`Matriz responsiva: ${rotas.length * viewports.length} combinações de rota e viewport aprovadas.`);

  // A preferência visual não modifica dados financeiros e funciona offline.
  await navegar('Configurações');
  await esperar(segundo, "!!document.querySelector('.cash-configuracoes-abas')", 'Ajustes indisponível');
  assert.equal(await avaliar(segundo, "document.querySelectorAll('.cash-configuracoes-abas a').length"), 5);
  assert.equal(await avaliar(segundo, "!!document.querySelector('app-configuracoes-page #aparencia')?.getClientRects().length"), false);
  await avaliar(segundo, "document.querySelector('.cash-configuracoes-abas a[href$=sobre]').click()");
  await esperar(segundo, "document.querySelector('#sobre')?.checkVisibility()", 'Sobre indisponível offline');
  assert.equal(await avaliar(segundo, "document.querySelector('#sobre [data-versao]').textContent.trim()"), versaoEsperada);
  assert.equal(await avaliar(segundo, "document.querySelector('#sobre [data-build-commit]')?.getAttribute('data-build-commit') ?? null"), buildEsperado.commit);
  console.log('Identidade do build disponível offline.');
  await avaliar(segundo, "document.querySelector('.cash-perfil-abrir').focus(); document.querySelector('.cash-perfil-abrir').click()");
  await esperar(segundo, "!!document.querySelector('#cash-perfil:popover-open a') && !document.querySelector(':modal')", 'Perfil local não abriu');
  assert.equal(await avaliar(segundo, "document.querySelector('#cash-perfil [data-build-commit]')?.getAttribute('data-build-commit') ?? null"), buildEsperado.commit);
  await segundo('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await segundo('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await esperar(segundo, "document.activeElement === document.querySelector('.cash-perfil-abrir')", 'Perfil não devolveu foco ao cabeçalho');
  await avaliar(segundo, "document.querySelector('.cash-perfil-abrir').focus(); document.querySelector('.cash-perfil-abrir').click(); document.querySelector('.cash-tema-alternar').click()");
  await esperar(segundo, "document.documentElement.dataset.tema === 'claro' && getComputedStyle(document.documentElement).getPropertyValue('--fundo-aplicacao').trim() === '#f6f6f7'", 'Tema claro não aplicado');
  await recarregar(segundo);
  await esperar(segundo, "document.documentElement.dataset.tema === 'claro' && document.querySelector('.cash-tema-alternar').getAttribute('aria-label') === 'Ativar tema escuro'", 'Tema claro não persistiu');
  await avaliar(segundo, "document.querySelector('.cash-perfil-abrir').focus(); document.querySelector('.cash-perfil-abrir').click(); document.querySelector('.cash-tema-alternar').click()");
  await esperar(segundo, "document.documentElement.dataset.tema === 'escuro'", 'Tema escuro não restaurado');

  // Publica uma segunda versão do manifesto apenas no servidor descartável.
  // Os recursos são os mesmos, mas o hash da versão muda com appData.
  // Não modifica dist, não limpa caches e não usa dados reais.
  const manifestoOriginal = JSON.parse(await readFile(resolve(pasta, 'ngsw.json'), 'utf8'));
  manifestoAtualizado = Buffer.from(JSON.stringify({
    ...manifestoOriginal,
    timestamp: manifestoOriginal.timestamp + 1,
    appData: { ...manifestoOriginal.appData, testeAtualizacao: 'segunda-versao' },
  }));
  offline = false;
  await navegar('Transações');
  await esperar(segundo, "!!document.querySelector('#abrir-transacao')", 'Formulário de transação indisponível após navegação');
  await avaliar(segundo, "(() => { if (!document.querySelector('#formulario-transacao')) document.querySelector('#abrir-transacao').click(); })()");
  await esperar(segundo, "!!document.querySelector('#formulario-transacao')", 'Formulário de transação não abriu');
  const campoDescricao = "document.querySelector('#descricao-transacao')";
  await esperar(segundo, "!!document.querySelector('#formulario-transacao dialog[open], app-transacoes-page dialog[open] #descricao-transacao')", 'Cadastro indisponível antes da atualização');
  await avaliar(segundo, `(() => {
    const campo = ${campoDescricao};
    campo.value = 'Rascunho não enviado';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  const documentoAntes = await avaliar(segundo, 'performance.timeOrigin');
  // Protocolo do Angular SW: inicia verificação real sem expor APIs de teste na aplicação.
  await avaliar(segundo, "navigator.serviceWorker.controller.postMessage({ action: 'CHECK_FOR_UPDATES', nonce: 987654321 })");
  await esperar(segundo, "document.body.innerText.includes('Nova versão disponível')", 'Nova versão não anunciada');
  assert.equal(await avaliar(segundo, 'performance.timeOrigin'), documentoAntes, 'Atualização recarregou a página');
  assert.equal(await avaliar(segundo, campoDescricao + '.value'), 'Rascunho não enviado', 'Atualização perdeu o rascunho');
  assert.equal(await avaliar(segundo, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"), false, 'Rascunho não protegeu a recarga');
  // Descarte voluntário pela UI antes de recarregar a nova versão.
  await avaliar(segundo, "([...document.querySelector('#formulario-transacao').querySelectorAll('button')].find(b => b.textContent.trim() === 'Descartar')).click()");
  await esperar(segundo, "!!document.querySelector('app-dialogo-confirmacao dialog[open]')", 'Confirmação de descarte ausente');
  await avaliar(segundo, "document.querySelector('app-dialogo-confirmacao dialog[open] app-botao button').click()");
  await esperar(segundo, "!document.querySelector('#formulario-transacao')", 'Descarte não concluído');
  assert.equal(await avaliar(segundo, "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"), true, 'Descarte não liberou a recarga');
  await recarregar(segundo);
  await esperar(segundo, "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke')", 'Atualização perdeu transação persistida');
  await esperar(segundo, "document.querySelector('app-transacoes-page')?.innerText.includes('12,34')", 'Atualização alterou valor persistido');
  await esperar(segundo, "!document.body.innerText.includes('Nova versão disponível')", 'Aviso não desapareceu após reload');
  await verificarCache(segundo);
  offline = true;
  await recarregar(segundo);
  await esperar(segundo, "document.querySelector('app-transacoes-page')?.innerText.includes('Compra fictícia smoke')", 'Nova versão indisponível offline');
  await navegar('Planejamento');
  await esperar(segundo, "document.querySelector('app-planejamento-page input[type=range]')?.value === '42'", 'Atualização perdeu configuração persistida');
  console.log('PWA_ATUALIZACAO_OK: versão anunciada sem reload, rascunho intacto, recarga voluntária e dados preservados offline.');

  // Encerra o Worker da página antes de danificar o SQLite do perfil descartável.
  offline = false;
  const urlManifesto = await avaliar(segundo, "document.querySelector('link[rel=manifest]').href");
  await segundo('Page.navigate', { url: urlManifesto });
  await esperar(segundo, `location.href === ${JSON.stringify(urlManifesto)} && document.readyState === 'complete'`, 'Documento de apoio não abriu');
  await avaliar(segundo, `navigator.locks.request('csharp-cash-sqlite', async () => {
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
  })`);
  await segundo('Page.navigate', { url });
  const formularioRecuperacao = "Array.from(document.querySelectorAll('app-root main form')).find(form => form.textContent.includes('Recuperar backup'))";
  await esperar(segundo, `!!(${formularioRecuperacao})`, 'Banco corrompido não ofereceu recuperação');
  for (const largura of [320, 1440, 3440]) {
    await segundo('Emulation.setDeviceMetricsOverride', {
      width: largura, height: 900, deviceScaleFactor: 1, mobile: false,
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
  await avaliar(segundo, `(() => {
    const form = ${formularioRecuperacao};
    form.querySelector('input[type=password]').value = ${JSON.stringify(senhaTeste)};
    form.querySelector('input[type=checkbox]').click();
    form.querySelector('button[type=submit]').click();
  })()`);
  await esperar(segundo, "document.querySelector('app-planejamento-page input[type=range]')?.value === '42'", 'Recuperação pelo formulário não restaurou os dados');
  await recarregar(segundo);
  await esperar(segundo, "document.querySelector('app-planejamento-page input[type=range]')?.value === '42'", 'Banco recuperado não persistiu após recarga');
  console.log('RECUPERACAO_OK: restauração cifrada na tela de falha e reabertura confirmadas.');

  console.log('SMOKE_APLICACAO_OK: gravação, abas, reload e offline em ' + base);
  }
} catch (erro) {
  console.error('Diagnóstico do Chrome:\\n' + diagnosticos.join('\\n'));
  throw erro;
} finally {
  for (const ws of sockets) ws.close();
  if (navegador && navegador.exitCode === null) {
    const fim = new Promise((resolver) => navegador.once('exit', resolver));
    navegador.kill();
    await fim;
  }
  servidor.close();
  await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
