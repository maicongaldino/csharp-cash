import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as aguardar } from 'node:timers/promises';
import { HEADERS_SEGURANCA } from '../publicacao/headers-seguranca.mjs';
import { criarManipuladorProxy } from '../publicacao/wrangler/proxy-worker.mjs';
import { criarAuditoriaAcessibilidade } from './auditar-acessibilidade.mjs';
import { avaliar, conectar as conectarCdp, esperar } from './cdp.mjs';
import { resolverNavegador } from './navegador.mjs';

const SEPARADOR = '\u001e';
const GUID_WEBSOCKET = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const SEGREDO_PROXY = randomBytes(32).toString('hex');
const COOKIE_SESSAO = '__Host-cash-session';
const pastaDist = resolve('dist/csharp-cash');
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

function lerCookies(header) {
  const mapa = new Map();
  if (!header) return mapa;
  for (const parte of header.split(';')) {
    const [k, ...v] = parte.trim().split('=');
    if (k) mapa.set(k, v.join('='));
  }
  return mapa;
}

function codificarQuadroTextoWs(texto) {
  const payload = Buffer.from(texto, 'utf8');
  if (payload.length < 126) {
    return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  }
  const cabecalho = Buffer.alloc(4);
  cabecalho[0] = 0x81;
  cabecalho[1] = 126;
  cabecalho.writeUInt16BE(payload.length, 2);
  return Buffer.concat([cabecalho, payload]);
}

function lerQuadrosClienteWs(buffer) {
  const mensagens = [];
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const opcode = buffer[offset] & 0x0f;
    const mascarado = (buffer[offset + 1] & 0x80) !== 0;
    let tamanho = buffer[offset + 1] & 0x7f;
    let inicio = offset + 2;
    if (tamanho === 126) {
      if (inicio + 2 > buffer.length) break;
      tamanho = buffer.readUInt16BE(inicio);
      inicio += 2;
    } else if (tamanho === 127) {
      break;
    }
    const inicioDados = inicio + (mascarado ? 4 : 0);
    if (inicioDados + tamanho > buffer.length) break;
    const dados = Buffer.alloc(tamanho);
    if (mascarado) {
      const mascara = buffer.subarray(inicio, inicio + 4);
      for (let i = 0; i < tamanho; i++) {
        dados[i] = buffer[inicioDados + i] ^ mascara[i % 4];
      }
    } else {
      buffer.copy(dados, 0, inicioDados, inicioDados + tamanho);
    }
    mensagens.push({ opcode, texto: dados.toString('utf8') });
    offset = inicioDados + tamanho;
  }
  return { mensagens, restante: buffer.subarray(offset) };
}

function criarContaInicial(usuario) {
  return {
    usuario,
    geracao: randomUUID(),
    revisao: 1,
    planejamento: null,
    cartoes: [],
    condicoes: [],
    transacoes: [],
  };
}

function criarServidorApiSimulada() {
  const contas = new Map([
    ['conta-a@cash.invalid', criarContaInicial('11111111-1111-4111-8111-111111111111')],
    ['conta-b@cash.invalid', criarContaInicial('22222222-2222-4222-8222-222222222222')],
  ]);
  const contasPorId = new Map([...contas.values()].map((c) => [c.usuario, c]));
  const sessoes = new Map();
  const csrfPreLogin = new Set();
  const socketsPorUsuario = new Map();
  const estado = { indisponivel: false, requisicoes: 0 };

  function emitirAviso(conta) {
    const conexoes = socketsPorUsuario.get(conta.usuario);
    if (!conexoes?.size) return;
    const quadro =
      JSON.stringify({
        type: 1,
        target: 'ContaAlterada',
        arguments: [
          {
            nome: 'ContaAlterada',
            versao: 1,
            id: randomUUID(),
            geracao: conta.geracao,
            revisao: conta.revisao,
          },
        ],
      }) + SEPARADOR;
    const frame = codificarQuadroTextoWs(quadro);
    for (const socket of conexoes) {
      if (!socket.destroyed) socket.write(frame);
    }
  }

  function resolverSessao(req) {
    const cookies = lerCookies(req.headers.cookie);
    const id = cookies.get(COOKIE_SESSAO);
    if (!id) return null;
    return sessoes.get(id) ?? null;
  }

  function lerCorpo(req) {
    return new Promise((resolver, rejeitar) => {
      const partes = [];
      req.on('data', (p) => partes.push(p));
      req.on('end', () => resolver(Buffer.concat(partes).toString('utf8')));
      req.on('error', rejeitar);
    });
  }

  const servidor = createServer(async (req, res) => {
    estado.requisicoes += 1;
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers['x-cash-proxy'] !== SEGREDO_PROXY) {
      res.writeHead(401).end();
      return;
    }
    if (estado.indisponivel) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ title: 'Serviço indisponível' }));
      return;
    }

    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;
    const metodo = req.method;

    if (metodo === 'GET' && path === '/auth/csrf') {
      const token = randomBytes(16).toString('hex');
      csrfPreLogin.add(token);
      res.writeHead(204, {
        'Set-Cookie': `XSRF-TOKEN=${token}; Secure; SameSite=Strict; Path=/`,
      });
      res.end();
      return;
    }

    if (metodo === 'POST' && path === '/auth/entrar') {
      const csrf = req.headers['x-xsrf-token'];
      if (!csrf || !csrfPreLogin.has(String(csrf))) {
        res.writeHead(403).end();
        return;
      }
      const corpo = JSON.parse((await lerCorpo(req)) || '{}');
      const conta = contas.get(String(corpo.email ?? '').toLowerCase());
      if (!conta || corpo.senha !== 'SenhaSintetica#2026') {
        res.writeHead(401).end();
        return;
      }
      const ref = randomBytes(32).toString('base64url');
      const csrfPos = randomBytes(16).toString('hex');
      sessoes.set(ref, { id: ref, usuario: conta.usuario, csrf: csrfPos });
      res.writeHead(204, {
        'Set-Cookie': `${COOKIE_SESSAO}=${ref}; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200`,
      });
      res.end();
      return;
    }

    const sessao = resolverSessao(req);
    if (!sessao) {
      res.writeHead(401).end();
      return;
    }
    const conta = contasPorId.get(sessao.usuario);

    if (metodo === 'GET' && (path === '/api/sessao/' || path === '/api/sessao')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ usuario: sessao.usuario, antiforgery: sessao.csrf }));
      return;
    }

    if (metodo !== 'GET' && req.headers['x-xsrf-token'] !== sessao.csrf) {
      res.writeHead(403).end();
      return;
    }

    if (metodo === 'POST' && path === '/api/sessao/sair') {
      const corpo = JSON.parse((await lerCorpo(req)) || '{}');
      if (corpo.todas) {
        for (const [k, s] of sessoes) {
          if (s.usuario === sessao.usuario) sessoes.delete(k);
        }
      } else {
        sessoes.delete(sessao.id);
      }
      res.writeHead(204, {
        'Set-Cookie': `${COOKIE_SESSAO}=; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
      });
      res.end();
      return;
    }

    const etag = `"${conta.geracao}-${conta.revisao}"`;
    if (metodo === 'GET' && path === '/api/v1/cadastros') {
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { ETag: etag }).end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json', ETag: etag });
      res.end(
        JSON.stringify({
          geracao: conta.geracao,
          revisao: conta.revisao,
          planejamento: conta.planejamento,
          cartoes: conta.cartoes,
          condicoes: conta.condicoes,
        }),
      );
      return;
    }

    if (metodo === 'GET' && path === '/api/v1/transacoes') {
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, { ETag: etag }).end();
        return;
      }
      const despesasCentavos = conta.transacoes.reduce((acc, t) => acc + t.centavos, 0);
      res.writeHead(200, { 'Content-Type': 'application/json', ETag: etag });
      res.end(
        JSON.stringify({
          geracao: conta.geracao,
          revisao: conta.revisao,
          receitasCentavos: 0,
          despesasCentavos,
          quantidade: conta.transacoes.length,
          itens: conta.transacoes,
        }),
      );
      return;
    }

    if (metodo === 'POST' && path === '/api/v1/cartoes') {
      const corpo = JSON.parse(await lerCorpo(req));
      const existente = conta.cartoes.find((c) => c.id === corpo.id);
      const versao = (existente?.versao ?? 0) + 1;
      const item = {
        id: corpo.id,
        versao,
        nome: corpo.nome,
        arquivado: Boolean(corpo.arquivado),
        limiteCentavos: corpo.limiteCentavos ?? null,
      };
      conta.cartoes = existente
        ? conta.cartoes.map((c) => (c.id === corpo.id ? item : c))
        : [item, ...conta.cartoes];
      conta.revisao += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: item.id, versao, revisao: conta.revisao }));
      emitirAviso(conta);
      return;
    }

    if (metodo === 'POST' && path === '/api/v1/transacoes') {
      const corpo = JSON.parse(await lerCorpo(req));
      const item = {
        id: corpo.id,
        versao: 1,
        tipo: corpo.tipo,
        descricao: corpo.descricao,
        categoria: corpo.categoria,
        centavos: corpo.centavos,
        data: corpo.data,
        meio: corpo.meio,
        cartao: corpo.cartao ?? null,
        fixo: null,
        competencia: null,
      };
      conta.transacoes = [item, ...conta.transacoes];
      conta.revisao += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: item.id, versao: 1, revisao: conta.revisao }));
      emitirAviso(conta);
      return;
    }

    res.writeHead(404).end();
  });

  function aceitarUpgradeHub(req, socket, origemEsperada) {
    if (req.headers.origin !== origemEsperada) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    const sessao = resolverSessao(req);
    if (!sessao) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    const chave = req.headers['sec-websocket-key'];
    const aceite = createHash('sha1')
      .update(chave + GUID_WEBSOCKET)
      .digest('base64');
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        'Sec-WebSocket-Accept: ' + aceite,
        '',
        '',
      ].join('\r\n'),
    );

    if (!socketsPorUsuario.has(sessao.usuario)) {
      socketsPorUsuario.set(sessao.usuario, new Set());
    }
    const grupo = socketsPorUsuario.get(sessao.usuario);
    grupo.add(socket);

    let acumulado = Buffer.alloc(0);
    let handshakeFeito = false;
    socket.on('data', (chunk) => {
      acumulado = Buffer.concat([acumulado, chunk]);
      const { mensagens, restante } = lerQuadrosClienteWs(acumulado);
      acumulado = restante;
      for (const msg of mensagens) {
        if (msg.opcode === 0x08) {
          socket.end();
          return;
        }
        if (msg.opcode !== 0x01) continue;
        if (!handshakeFeito && msg.texto.includes('"protocol":"json"')) {
          handshakeFeito = true;
          socket.write(codificarQuadroTextoWs('{}' + SEPARADOR));
        }
      }
    });
    socket.on('close', () => grupo.delete(socket));
    socket.on('error', () => grupo.delete(socket));
  }

  return { servidor, estado, aceitarUpgradeHub };
}

async function preencherInput(comando, seletor, valor) {
  await avaliar(
    comando,
    `(() => {
      const el = document.querySelector(${JSON.stringify(seletor)});
      if (!el) throw new Error('Campo ausente: ' + ${JSON.stringify(seletor)});
      el.focus();
      el.value = ${JSON.stringify(valor)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
    })()`,
  );
}

async function conectarNavegador(wsUrl, sockets) {
  const ws = new WebSocket(wsUrl);
  sockets.push(ws);
  await new Promise((resolver, rejeitar) => {
    ws.addEventListener('open', resolver, { once: true });
    ws.addEventListener('error', () => rejeitar(new Error('Falha WS navegador')), { once: true });
  });
  let seq = 0;
  return (method, params = {}) =>
    new Promise((resolver, rejeitar) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        ws.removeEventListener('message', receber);
        rejeitar(new Error('Timeout CDP navegador: ' + method));
      }, 15_000);
      function receber(evento) {
        const resposta = JSON.parse(evento.data);
        if (resposta.id !== id) return;
        clearTimeout(timer);
        ws.removeEventListener('message', receber);
        if (resposta.error) rejeitar(new Error(JSON.stringify(resposta.error)));
        else resolver(resposta.result);
      }
      ws.addEventListener('message', receber);
      ws.send(JSON.stringify({ id, method, params }));
    });
}

async function abrirAbaIsolada(endpoint, browser, sockets, registrar, url) {
  const { browserContextId } = await browser('Target.createBrowserContext');
  const { targetId } = await browser('Target.createTarget', {
    url,
    browserContextId,
  });
  const alvos = await (await fetch(endpoint + '/json/list')).json();
  const alvo = alvos.find((item) => item.id === targetId);
  assert.ok(alvo, 'Alvo de página isolada não encontrado');
  const pagina = await conectarCdp(alvo, sockets, registrar);
  return { pagina, browserContextId };
}

const perfil = await mkdtemp(resolve(tmpdir(), 'cash-auth-'));
const auditoria = await criarAuditoriaAcessibilidade();
const api = criarServidorApiSimulada();
const manipuladorProxy = criarManipuladorProxy();

let fachada;
let navegador;
const sockets = [];
const diagnosticos = [];
const registrar = (msg) => {
  diagnosticos.push(msg);
  if (diagnosticos.length > 80) diagnosticos.shift();
};

try {
  await new Promise((resolver, rejeitar) => {
    api.servidor.once('error', rejeitar);
    api.servidor.listen(0, '127.0.0.1', resolver);
  });
  const origemApi = `http://127.0.0.1:${api.servidor.address().port}/`;
  const envProxy = {
    CASH_API_ORIGEM: origemApi,
    CASH_PROXY_SEGREDO: SEGREDO_PROXY,
    CASH_PROXY_PERMITIR_LOCAL: 'true',
    ASSETS: {
      fetch: async (request) => {
        const caminho = new URL(request.url).pathname;
        const arquivo = resolve(pastaDist, caminho.slice(1));
        if (arquivo !== pastaDist && !arquivo.startsWith(pastaDist + sep)) {
          return new Response(null, { status: 403 });
        }
        const destino = extname(arquivo) ? arquivo : resolve(pastaDist, 'index.html');
        try {
          const bytes = await readFile(destino);
          return new Response(bytes, {
            status: 200,
            headers: {
              ...HEADERS_SEGURANCA,
              'Content-Type': tipos[extname(destino)] ?? 'application/octet-stream',
            },
          });
        } catch {
          return new Response(null, { status: 404 });
        }
      },
    },
  };

  fachada = createServer(async (req, res) => {
    const origemLocal = `http://127.0.0.1:${fachada.address().port}`;
    const corpo = !['GET', 'HEAD'].includes(req.method)
      ? await new Promise((resolver, rejeitar) => {
          const partes = [];
          req.on('data', (p) => partes.push(p));
          req.on('end', () => resolver(Buffer.concat(partes)));
          req.on('error', rejeitar);
        })
      : undefined;
    const requisicao = new Request(origemLocal + req.url, {
      method: req.method,
      headers: req.headers,
      body: corpo,
    });
    const resposta = await manipuladorProxy(requisicao, envProxy);
    const cabecalhos = {};
    for (const [k, v] of resposta.headers.entries()) {
      if (k.toLowerCase() !== 'set-cookie') cabecalhos[k] = v;
    }
    const cookies = resposta.headers.getSetCookie();
    if (cookies.length) cabecalhos['Set-Cookie'] = cookies;
    res.writeHead(resposta.status, cabecalhos);
    if (resposta.body) {
      res.end(Buffer.from(await resposta.arrayBuffer()));
    } else {
      res.end();
    }
  });

  fachada.on('upgrade', (req, socket) => {
    const origemLocal = `http://127.0.0.1:${fachada.address().port}`;
    const url = new URL(req.url, origemLocal);
    if (url.pathname !== '/hub/avisos' || url.searchParams.has('access_token')) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    api.aceitarUpgradeHub(req, socket, origemLocal);
  });

  await new Promise((resolver, rejeitar) => {
    fachada.once('error', rejeitar);
    fachada.listen(0, '127.0.0.1', resolver);
  });
  const origem = `http://127.0.0.1:${fachada.address().port}`;

  const executavel = resolverNavegador();
  navegador = spawn(
    executavel,
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--user-data-dir=' + perfil,
      '--remote-debugging-port=0',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );

  let porta;
  const limite = Date.now() + 90_000;
  while (!porta && Date.now() < limite) {
    try {
      porta = (await readFile(resolve(perfil, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
    } catch {}
    if (!porta) await aguardar(200);
  }
  assert.ok(porta, 'DevTools indisponível');
  const endpoint = 'http://127.0.0.1:' + porta;

  const versaoCdp = await (await fetch(endpoint + '/json/version')).json();
  const browser = await conectarNavegador(versaoCdp.webSocketDebuggerUrl, sockets);

  const { pagina: nav1 } = await abrirAbaIsolada(
    endpoint,
    browser,
    sockets,
    registrar,
    `${origem}/dashboard?modo=autenticado`,
  );
  const { pagina: nav2 } = await abrirAbaIsolada(
    endpoint,
    browser,
    sockets,
    registrar,
    `${origem}/dashboard?modo=autenticado`,
  );

  // 1. Semear resíduo legado em OPFS e localStorage antes de autenticar para provar que não é lido nem apagado.
  await esperar(nav1, "location.pathname === '/entrar'", 'Guard não redirecionou para /entrar');
  await esperar(
    nav2,
    "location.pathname === '/entrar'",
    'Navegador 2 não redirecionou para /entrar',
  );
  await avaliar(
    nav1,
    `(async () => {
      localStorage.setItem('cash-legado-sentinela', 'intacto');
      const raiz = await navigator.storage.getDirectory();
      const arq = await raiz.getFileHandle('legado-antigo.db', { create: true });
      const w = await arq.createWritable();
      await w.write('SQLITE-LEGADO-FICTICIO');
      await w.close();
    })()`,
  );

  // 2. Auditoria Axe na tela de entrada e recuperação de acesso.
  await auditoria.auditar(nav1, 'entrar-escuro');
  await avaliar(nav1, 'document.querySelector(\'a[href="/recuperar-acesso"]\').click()');
  await esperar(
    nav1,
    "location.pathname === '/recuperar-acesso'",
    'Rota /recuperar-acesso não abriu',
  );
  await auditoria.auditar(nav1, 'recuperar-acesso-escuro');
  await avaliar(nav1, 'document.querySelector(\'a[href="/entrar"]\').click()');
  await esperar(nav1, "location.pathname === '/entrar'", 'Retorno para /entrar falhou');

  // 3. Erro distinto para credenciais inválidas (401) e indisponibilidade (503).
  await preencherInput(nav1, '#acesso-email', 'conta-a@cash.invalid');
  await preencherInput(nav1, '#acesso-senha', 'errada');
  await avaliar(nav1, 'document.querySelector(\'button[type="submit"]\').click()');
  await esperar(
    nav1,
    "document.querySelector('[data-erro-acesso]')?.textContent?.includes('inválidos')",
    'Mensagem de credenciais inválidas ausente',
  );

  api.estado.indisponivel = true;
  await preencherInput(nav1, '#acesso-senha', 'SenhaSintetica#2026');
  await avaliar(nav1, 'document.querySelector(\'button[type="submit"]\').click()');
  await esperar(
    nav1,
    "document.querySelector('[data-erro-acesso]')?.textContent?.includes('indisponível')",
    'Mensagem de servidor indisponível ausente',
  );
  api.estado.indisponivel = false;

  // 4. Login na Conta A (vazia) nos dois navegadores isolados.
  for (const nav of [nav1, nav2]) {
    await preencherInput(nav, '#acesso-email', 'conta-a@cash.invalid');
    await preencherInput(nav, '#acesso-senha', 'SenhaSintetica#2026');
    await avaliar(nav, 'document.querySelector(\'button[type="submit"]\').click()');
    await esperar(nav, "location.pathname === '/dashboard'", 'Dashboard autenticado não abriu');
    await esperar(
      nav,
      "document.querySelector('[data-sincronizacao]')?.textContent?.includes('Tempo real ativo')",
      'SignalR não conectou no navegador',
    );
  }

  // 5. Conferir ausência de cookie HttpOnly e de JWT/dados financeiros em storage.
  const segurancaNavegador = await avaliar(
    nav1,
    `(() => ({
      cookie: document.cookie,
      local: Object.entries(localStorage),
      session: Object.entries(sessionStorage),
    }))()`,
  );
  assert.equal(
    segurancaNavegador.cookie.includes(COOKIE_SESSAO),
    false,
    'Cookie HttpOnly exposto ao JS',
  );
  assert.equal(
    JSON.stringify(segurancaNavegador.local).includes('eyJ'),
    false,
    'JWT encontrado em localStorage',
  );
  assert.equal(segurancaNavegador.session.length, 0, 'sessionStorage não deveria guardar dados');

  // 6. Convergência automática entre dois navegadores (Cartão + Transação).
  await avaliar(nav2, 'document.querySelector(\'nav a[href="/carteira"]\').click()');
  await esperar(nav2, "location.pathname === '/carteira'", 'Nav 2 não abriu Carteira');
  await avaliar(nav1, 'document.querySelector(\'nav a[href="/carteira"]\').click()');
  await esperar(nav1, "location.pathname === '/carteira'", 'Nav 1 não abriu Carteira');

  await avaliar(
    nav1,
    `Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Adicionar cartão')).click()`,
  );
  await esperar(nav1, "!!document.querySelector('#nome-cartao')", 'Formulário de cartão não abriu');
  await preencherInput(nav1, '#nome-cartao', 'Cartão Tempo Real');
  await preencherInput(nav1, '#limite-cartao', '250000');
  const inicioConvergencia = Date.now();
  await avaliar(
    nav1,
    'document.querySelector(\'#formulario-cartao button[type="submit"]\').click()',
  );
  await esperar(
    nav2,
    "document.body.innerText.includes('Cartão Tempo Real')",
    'Navegador 2 não convergiu automaticamente após cadastro do cartão',
  );
  const latenciaCartaoMs = Date.now() - inicioConvergencia;
  console.log(`Convergência em tempo real (dois navegadores): ${latenciaCartaoMs} ms`);
  assert.ok(latenciaCartaoMs < 5000, 'Latência de convergência excedeu limite do ensaio');

  // 7. Modo offline no Navegador 2 deve exibir aviso claro sem apagar estado carregado.
  await nav2('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
  await avaliar(nav2, "window.dispatchEvent(new Event('offline'))");
  await esperar(
    nav2,
    "document.querySelector('[data-aviso-offline]')?.textContent?.includes('Sem conexão')",
    'Aviso offline ausente no modo autenticado',
  );
  assert.equal(
    await avaliar(nav2, "document.body.innerText.includes('Cartão Tempo Real')"),
    true,
    'Dados em memória sumiram ao ficar offline',
  );
  await nav2('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await avaliar(nav2, "window.dispatchEvent(new Event('online'))");
  await esperar(
    nav2,
    "!document.querySelector('[data-aviso-offline]')",
    'Aviso offline não desapareceu ao voltar online',
  );

  // 8. Auditoria Axe em Dashboard e Configurações autenticadas (sem abas Backup/Restaurar legadas).
  await avaliar(nav1, 'document.querySelector(\'nav a[href="/dashboard"]\').click()');
  await esperar(nav1, "location.pathname === '/dashboard'", 'Retorno ao Dashboard falhou');
  await auditoria.auditar(nav1, 'dashboard-autenticado-escuro');

  await avaliar(nav1, 'document.querySelector(\'nav a[href="/configuracoes"]\').click()');
  await esperar(nav1, "location.pathname === '/configuracoes'", 'Configurações não abriu');
  const abasConfig = await avaliar(
    nav1,
    "Array.from(document.querySelectorAll('.cash-configuracoes-abas a')).map(a => a.textContent.trim())",
  );
  assert.deepEqual(abasConfig, ['Conta', 'Aparência', 'Notificações', 'Sobre']);
  await auditoria.auditar(nav1, 'configuracoes-autenticado-escuro');

  // 9. Logout e troca para Conta B devem isolar completamente o estado em memória.
  await avaliar(
    nav1,
    `Array.from(document.querySelectorAll('app-configuracoes-page button')).find(b => b.textContent.includes('Sair deste dispositivo')).click()`,
  );
  await esperar(nav1, "location.pathname === '/entrar'", 'Logout não retornou para /entrar');

  await preencherInput(nav1, '#acesso-email', 'conta-b@cash.invalid');
  await preencherInput(nav1, '#acesso-senha', 'SenhaSintetica#2026');
  await avaliar(nav1, 'document.querySelector(\'button[type="submit"]\').click()');
  await esperar(nav1, "location.pathname === '/dashboard'", 'Login da Conta B falhou');
  await avaliar(nav1, 'document.querySelector(\'nav a[href="/carteira"]\').click()');
  await esperar(nav1, "location.pathname === '/carteira'", 'Carteira da Conta B não abriu');
  assert.equal(
    await avaliar(nav1, "document.body.innerText.includes('Cartão Tempo Real')"),
    false,
    'Dados da Conta A vazaram para a Conta B',
  );

  // 10. Confirmar que resíduos legados (localStorage e OPFS) permaneceram intactos sem leitura/exclusão.
  const legadoIntacto = await avaliar(
    nav1,
    `(async () => {
      const raiz = await navigator.storage.getDirectory();
      const arq = await raiz.getFileHandle('legado-antigo.db');
      const texto = await (await arq.getFile()).text();
      return localStorage.getItem('cash-legado-sentinela') === 'intacto' && texto === 'SQLITE-LEGADO-FICTICIO';
    })()`,
  );
  assert.equal(legadoIntacto, true, 'Resíduo legado foi alterado ou apagado');

  auditoria.finalizar();
  console.log('Ensaio E2E autenticado concluído com sucesso.');
} catch (erro) {
  console.error('Diagnóstico Chrome autenticado:\n' + diagnosticos.join('\n'));
  throw erro;
} finally {
  for (const ws of sockets) ws.close();
  if (navegador && navegador.exitCode === null) {
    const fim = new Promise((resolver) => navegador.once('exit', resolver));
    navegador.kill();
    await fim;
  }
  fachada?.close();
  api.servidor.close();
  await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
