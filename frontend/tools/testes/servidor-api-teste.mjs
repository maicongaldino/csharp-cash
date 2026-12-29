import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { HEADERS_SEGURANCA } from '../publicacao/headers-seguranca.mjs';
import { criarManipuladorProxy } from '../publicacao/wrangler/proxy-worker.mjs';
import { avaliar, esperar } from './cdp.mjs';

const SEPARADOR = '\u001e';
const GUID_WEBSOCKET = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const LIMITE_CENTAVOS = 4_503_599_627_370_495;
export const COOKIE_SESSAO_TESTE = '__Host-cash-session';
export const SENHA_CONTA_TESTE = 'SenhaSintetica#2026';

const TIPOS_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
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
    nome: null,
    fotoUrl: null,
    geracao: randomUUID(),
    revisao: 1,
    planejamento: null,
    cartoes: [],
    condicoes: [],
    transacoes: [],
  };
}

function lerCorpo(req) {
  return new Promise((resolver, rejeitar) => {
    const partes = [];
    req.on('data', (p) => partes.push(p));
    req.on('end', () => resolver(Buffer.concat(partes).toString('utf8')));
    req.on('error', rejeitar);
  });
}

function selecionarCondicaoNaCompetencia(condicoes, fixoId, competencia) {
  const doFixo = condicoes
    .filter((c) => c.id === fixoId && c.inicio <= competencia && (!c.fim || c.fim >= competencia))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  return doFixo[doFixo.length - 1] ?? null;
}

/**
 * Cria o par proxy Cloudflare + API v1/SignalR simulada + assets estáticos em memória
 * para ensaios E2E do frontend autenticado.
 */
export async function iniciarServidorTesteAutenticado({
  pastaDist,
  pastaAnterior = null,
  porta = 0,
  cookieHttpLocal = false,
  contasIniciais = [
    ['conta-a@cash.invalid', '11111111-1111-4111-8111-111111111111'],
    ['conta-b@cash.invalid', '22222222-2222-4222-8222-222222222222'],
  ],
} = {}) {
  const segredoProxy = randomBytes(32).toString('hex');
  const nomeCookieSessao = cookieHttpLocal ? 'cash-session-local' : COOKIE_SESSAO_TESTE;
  const flagSecure = cookieHttpLocal ? '' : ' Secure;';
  const contas = new Map(contasIniciais.map(([email, id]) => [email, criarContaInicial(id)]));
  const contasPorId = new Map([...contas.values()].map((c) => [c.usuario, c]));
  const sessoes = new Map();
  const csrfPreLogin = new Set();
  const socketsPorUsuario = new Map();
  const estado = {
    offline: false,
    indisponivel: false,
    manifestoAtualizado: undefined,
    raiz: null,
    requisicoes: 0,
  };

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

  function carregarConta(email, snapshot) {
    const conta = contas.get(email.toLowerCase());
    if (!conta) throw new Error('Conta de teste desconhecida: ' + email);
    conta.geracao = randomUUID();
    conta.revisao = 1;
    conta.planejamento = snapshot.planejamento ? structuredClone(snapshot.planejamento) : null;
    conta.cartoes = structuredClone(snapshot.cartoes ?? []);
    conta.condicoes = structuredClone(snapshot.condicoes ?? []);
    conta.transacoes = structuredClone(snapshot.transacoes ?? []);
    emitirAviso(conta);
  }

  function resolverSessao(req) {
    const cookies = lerCookies(req.headers.cookie);
    const id = cookies.get(nomeCookieSessao);
    if (!id) return null;
    return sessoes.get(id) ?? null;
  }

  const apiServidor = createServer(async (req, res) => {
    estado.requisicoes += 1;
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers['x-cash-proxy'] !== segredoProxy) {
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

    if (metodo === 'GET' && path === '/auth/config') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ googleHabilitado: true, turnstileSiteKey: null }));
      return;
    }

    if (metodo === 'GET' && path === '/auth/csrf') {
      const token = randomBytes(16).toString('hex');
      csrfPreLogin.add(token);
      res.writeHead(204, {
        'Set-Cookie': `XSRF-TOKEN=${token};${flagSecure} SameSite=Strict; Path=/`,
      });
      res.end();
      return;
    }

    if (
      metodo === 'POST' &&
      [
        '/auth/registrar',
        '/auth/confirmar-email',
        '/auth/recuperar-senha',
        '/auth/redefinir-senha',
      ].includes(path)
    ) {
      const corpo = JSON.parse(await lerCorpo(req));
      const codigo = path === '/auth/confirmar-email' || path === '/auth/redefinir-senha';
      const senha = path === '/auth/registrar' || path === '/auth/redefinir-senha';
      if (!csrfPreLogin.has(req.headers['x-xsrf-token'])) res.writeHead(403).end();
      else if (
        !corpo.email ||
        !!corpo.senha !== senha ||
        corpo.confirmacao ||
        (codigo && corpo.codigo !== '01234567')
      )
        res.writeHead(400).end();
      else res.writeHead(codigo ? 204 : 202).end();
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
      if (!conta || corpo.senha !== SENHA_CONTA_TESTE) {
        res.writeHead(401).end();
        return;
      }
      const ref = randomBytes(32).toString('base64url');
      const csrfPos = randomBytes(16).toString('hex');
      sessoes.set(ref, { id: ref, usuario: conta.usuario, csrf: csrfPos });
      res.writeHead(204, {
        'Set-Cookie': `${nomeCookieSessao}=${ref};${flagSecure} HttpOnly; SameSite=Lax; Path=/; Max-Age=43200`,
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
      res.end(
        JSON.stringify({
          usuario: sessao.usuario,
          nome: conta?.nome ?? null,
          fotoUrl: conta?.fotoUrl ?? null,
          antiforgery: sessao.csrf,
        }),
      );
      return;
    }

    if (metodo !== 'GET' && req.headers['x-xsrf-token'] !== sessao.csrf) {
      res.writeHead(403).end();
      return;
    }

    if (metodo === 'PUT' && path === '/api/sessao/perfil') {
      const corpo = JSON.parse((await lerCorpo(req)) || '{}');
      if (corpo.nome !== undefined) {
        const limpo = typeof corpo.nome === 'string' ? corpo.nome.trim().replace(/\s+/g, ' ') : '';
        if (limpo && (limpo.length < 2 || limpo.length > 60)) {
          res.writeHead(400).end();
          return;
        }
        conta.nome = limpo || null;
      }
      if (corpo.removerFoto === true) {
        conta.fotoUrl = null;
      } else if (typeof corpo.fotoUrl === 'string' && corpo.fotoUrl.trim()) {
        conta.fotoUrl = corpo.fotoUrl.trim();
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ nome: conta.nome, fotoUrl: conta.fotoUrl }));
      return;
    }

    if (metodo === 'POST' && path === '/auth/renovar') {
      res.writeHead(204).end();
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
        'Set-Cookie': `${nomeCookieSessao}=;${flagSecure} HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
      });
      res.end();
      return;
    }

    if (metodo === 'POST' && path === '/api/sessao/excluir-conta/solicitar') {
      res.writeHead(202).end();
      return;
    }

    if (metodo === 'POST' && path === '/api/sessao/excluir-conta/confirmar') {
      const corpo = JSON.parse((await lerCorpo(req)) || '{}');
      if (corpo.codigo !== '12345678') {
        res.writeHead(400).end();
        return;
      }
      for (const [k, s] of sessoes) {
        if (s.usuario === sessao.usuario) sessoes.delete(k);
      }
      for (const [email, c] of contas) {
        if (c.usuario === sessao.usuario) contas.delete(email);
      }
      contasPorId.delete(sessao.usuario);
      res.writeHead(204, {
        'Set-Cookie': `${nomeCookieSessao}=;${flagSecure} HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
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
      const pagina = Math.max(1, Number(url.searchParams.get('pagina') ?? 1));
      const tamanho = Math.min(100, Math.max(1, Number(url.searchParams.get('tamanho') ?? 100)));
      if (pagina === 1 && req.headers['if-none-match'] === etag) {
        res.writeHead(304, { ETag: etag }).end();
        return;
      }
      const inicio = (pagina - 1) * tamanho;
      const itens = conta.transacoes.slice(inicio, inicio + tamanho);
      const receitasCentavos = conta.transacoes
        .filter((t) => t.tipo === 'receita')
        .reduce((acc, t) => acc + t.centavos, 0);
      const despesasCentavos = conta.transacoes
        .filter((t) => t.tipo === 'despesa')
        .reduce((acc, t) => acc + t.centavos, 0);
      res.writeHead(200, { 'Content-Type': 'application/json', ETag: etag });
      res.end(
        JSON.stringify({
          geracao: conta.geracao,
          revisao: conta.revisao,
          receitasCentavos,
          despesasCentavos,
          quantidade: conta.transacoes.length,
          itens,
        }),
      );
      return;
    }

    if (metodo === 'POST' && path === '/api/v1/planejamento') {
      const corpo = JSON.parse(await lerCorpo(req));
      const versao = (conta.planejamento?.versao ?? 0) + 1;
      conta.planejamento = {
        id: conta.planejamento?.id ?? corpo.id,
        versao,
        rendaCentavos: corpo.rendaCentavos,
        guardadoCentavos: corpo.guardadoCentavos,
        objetivoCentavos: corpo.objetivoCentavos,
        percentual: corpo.percentual,
        nomeObjetivo: corpo.nomeObjetivo ?? '',
      };
      conta.revisao += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: conta.planejamento.id, versao, revisao: conta.revisao }));
      emitirAviso(conta);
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

    if (metodo === 'POST' && path === '/api/v1/gastos-fixos') {
      const corpo = JSON.parse(await lerCorpo(req));
      const existentes = conta.condicoes.filter((c) => c.id === corpo.id);
      const versaoAtual = existentes.reduce((max, c) => Math.max(max, c.versao), 0);
      const versao = versaoAtual + 1;
      const nova = {
        id: corpo.id,
        versao,
        descricao: corpo.descricao,
        categoria: corpo.categoria,
        dia: corpo.dia,
        centavos: corpo.centavos,
        inicio: corpo.inicio,
        fim: corpo.fim ?? null,
      };
      const mesmaCompetencia = conta.condicoes.some(
        (c) => c.id === corpo.id && c.inicio === corpo.inicio,
      );
      if (mesmaCompetencia) {
        conta.condicoes = conta.condicoes.map((c) =>
          c.id === corpo.id ? (c.inicio === corpo.inicio ? nova : { ...c, versao }) : c,
        );
      } else {
        conta.condicoes = [
          ...conta.condicoes.map((c) => (c.id === corpo.id ? { ...c, versao } : c)),
          nova,
        ];
      }
      conta.revisao += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: corpo.id, versao, revisao: conta.revisao }));
      emitirAviso(conta);
      return;
    }

    if (metodo === 'POST' && path === '/api/v1/gastos-fixos/pagamentos') {
      const corpo = JSON.parse(await lerCorpo(req));
      const condicao = selecionarCondicaoNaCompetencia(
        conta.condicoes,
        corpo.fixo,
        corpo.competencia,
      );
      if (!condicao) {
        res.writeHead(422, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ title: 'Gasto fixo não vigente na competência.' }));
        return;
      }
      const item = {
        id: corpo.id,
        versao: 1,
        tipo: 'despesa',
        descricao: condicao.descricao,
        categoria: condicao.categoria,
        centavos: condicao.centavos,
        data: corpo.data,
        meio: corpo.meio,
        cartao: corpo.cartao ?? null,
        fixo: corpo.fixo,
        competencia: corpo.competencia,
      };
      conta.transacoes = [item, ...conta.transacoes];
      conta.revisao += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: item.id, versao: 1, revisao: conta.revisao }));
      emitirAviso(conta);
      return;
    }

    if (metodo === 'POST' && path === '/api/v1/transacoes') {
      const corpo = JSON.parse(await lerCorpo(req));
      const somaAtual = conta.transacoes
        .filter((t) => t.tipo === corpo.tipo)
        .reduce((acc, t) => acc + t.centavos, 0);
      if (
        !Number.isSafeInteger(corpo.centavos) ||
        corpo.centavos < 0 ||
        somaAtual + corpo.centavos > LIMITE_CENTAVOS
      ) {
        res.writeHead(422, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ title: 'O total monetário ultrapassa o limite seguro.' }));
        return;
      }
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
    if (estado.offline || req.headers.origin !== origemEsperada) {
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

  await new Promise((resolver, rejeitar) => {
    apiServidor.once('error', rejeitar);
    apiServidor.listen(0, '127.0.0.1', resolver);
  });

  const origemApi = `http://127.0.0.1:${apiServidor.address().port}/`;
  const manipuladorProxy = criarManipuladorProxy();
  const raizDist = resolve(pastaDist);
  const raizAnterior = pastaAnterior ? resolve(pastaAnterior) : null;

  const envProxy = {
    CASH_API_ORIGEM: origemApi,
    CASH_PROXY_SEGREDO: segredoProxy,
    CASH_PROXY_PERMITIR_LOCAL: 'true',
    ASSETS: {
      fetch: async (request) => {
        const caminho = new URL(request.url).pathname;
        const raiz = estado.raiz
          ? resolve(estado.raiz)
          : raizAnterior && !estado.manifestoAtualizado
            ? raizAnterior
            : raizDist;
        const arquivo = resolve(raiz, caminho.slice(1));
        if (arquivo !== raiz && !arquivo.startsWith(raiz + sep)) {
          return new Response(null, { status: 403 });
        }
        const destino = extname(arquivo) ? arquivo : resolve(raiz, 'index.html');
        try {
          const bytes =
            !estado.raiz &&
            !raizAnterior &&
            destino === resolve(raizDist, 'ngsw.json') &&
            estado.manifestoAtualizado
              ? estado.manifestoAtualizado
              : await readFile(destino);
          const nomeArquivo = destino.slice(raiz.length + 1).replaceAll('\\', '/');
          const semCache =
            nomeArquivo === 'index.html' ||
            nomeArquivo === 'ngsw.json' ||
            nomeArquivo === 'ngsw-worker.js' ||
            nomeArquivo === 'manifest.webmanifest' ||
            nomeArquivo === 'metadados-build.json';
          return new Response(bytes, {
            status: 200,
            headers: {
              ...HEADERS_SEGURANCA,
              'Content-Type': TIPOS_MIME[extname(destino)] ?? 'application/octet-stream',
              'Cache-Control': semCache
                ? 'no-cache, no-store, must-revalidate'
                : 'public, max-age=31536000, immutable',
            },
          });
        } catch {
          return new Response(null, { status: 404 });
        }
      },
    },
  };

  const fachada = createServer(async (req, res) => {
    if (estado.offline) {
      res.destroy();
      return;
    }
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
    aceitarUpgradeHub(req, socket, origemLocal);
  });

  await new Promise((resolver, rejeitar) => {
    fachada.once('error', rejeitar);
    fachada.listen(porta, '127.0.0.1', resolver);
  });

  const origem = `http://127.0.0.1:${fachada.address().port}`;

  return {
    origem,
    estado,
    carregarConta,
    fechar: () => {
      for (const grupo of socketsPorUsuario.values()) {
        for (const s of grupo) s.destroy();
      }
      fachada.close();
      apiServidor.close();
    },
  };
}

export async function autenticarNoNavegador(
  comando,
  email = 'conta-a@cash.invalid',
  senha = SENHA_CONTA_TESTE,
) {
  await esperar(
    comando,
    "location.pathname === '/entrar' && !!document.querySelector('#acesso-email')",
    'Tela de entrada indisponível para autenticação',
  );
  await avaliar(
    comando,
    `(() => {
      const campoEmail = document.querySelector('#acesso-email');
      const campoSenha = document.querySelector('#acesso-senha');
      campoEmail.focus();
      campoEmail.value = ${JSON.stringify(email)};
      campoEmail.dispatchEvent(new Event('input', { bubbles: true }));
      campoEmail.dispatchEvent(new Event('change', { bubbles: true }));
      campoSenha.focus();
      campoSenha.value = ${JSON.stringify(senha)};
      campoSenha.dispatchEvent(new Event('input', { bubbles: true }));
      campoSenha.dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('button[type="submit"]').click();
    })()`,
  );
  await esperar(
    comando,
    "location.pathname === '/dashboard' && !!document.querySelector('app-dashboard-page')",
    'Sessão autenticada não abriu o Dashboard',
  );
}
