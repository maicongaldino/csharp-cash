const ROTAS_RESERVADAS = ['/auth', '/api', '/hub'];
const TAMANHO_MINIMO_SEGREDO = 32;
const CABECALHO_PROXY = 'X-Cash-Proxy';
const CABECALHO_IP_CLIENTE = 'X-Cash-Client-Ip';
const COOKIE_SESSAO = '__Host-cash-session';

const CABECALHOS_ENTRADA_BLOQUEADOS = new Set([
  'x-cash-proxy',
  'x-cash-client-ip',
  'host',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'forwarded',
  'x-real-ip',
  'cf-connecting-ip',
  'cf-ipcountry',
  'cf-ray',
  'cf-visitor',
  'true-client-ip',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'keep-alive',
]);

const CABECALHOS_SAIDA_BLOQUEADOS = new Set(['x-cash-proxy', 'server', 'x-powered-by']);

const CABECALHOS_SEGURANCA_API = Object.freeze({
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  Vary: 'Cookie',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
});

export function ehRotaReservada(pathname) {
  return ROTAS_RESERVADAS.some(
    (prefixo) => pathname === prefixo || pathname.startsWith(prefixo + '/'),
  );
}

function caminhoSuspeito(urlBruta) {
  const inicioCaminho = urlBruta.indexOf('/', urlBruta.indexOf('://') + 3);
  const semOrigem = inicioCaminho >= 0 ? urlBruta.slice(inicioCaminho) : urlBruta;
  const caminhoBruto = semOrigem.split(/[?#]/, 1)[0];
  return (
    caminhoBruto.includes('//') ||
    caminhoBruto.includes('\\') ||
    /(?:^|\/)\.\.(?:\/|$)/.test(caminhoBruto) ||
    /%(?:2e|2f|5c)/i.test(caminhoBruto)
  );
}

function resolverOrigemApi(env) {
  const bruto = typeof env?.CASH_API_ORIGEM === 'string' ? env.CASH_API_ORIGEM.trim() : '';
  if (!bruto) return null;
  let origem;
  try {
    origem = new URL(bruto);
  } catch {
    return null;
  }
  const permiteLocal = env?.CASH_PROXY_PERMITIR_LOCAL === 'true';
  const protocoloValido =
    origem.protocol === 'https:' ||
    (permiteLocal &&
      origem.protocol === 'http:' &&
      (origem.hostname === '127.0.0.1' || origem.hostname === 'localhost'));
  if (
    !protocoloValido ||
    origem.username ||
    origem.password ||
    origem.search ||
    origem.hash ||
    origem.pathname !== '/'
  ) {
    return null;
  }
  return origem;
}

function resolverSegredoProxy(env) {
  const segredo = typeof env?.CASH_PROXY_SEGREDO === 'string' ? env.CASH_PROXY_SEGREDO : '';
  return segredo.length >= TAMANHO_MINIMO_SEGREDO ? segredo : null;
}

function respostaJson(status, corpo) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CABECALHOS_SEGURANCA_API,
    },
  });
}

function possuiCookieSessao(cookieHeader) {
  if (!cookieHeader) return false;
  return cookieHeader.split(';').some((parte) => parte.trim().startsWith(COOKIE_SESSAO + '='));
}

function construirCabecalhosEntrada(request, url, segredo, ehUpgradeHub) {
  const saida = new Headers();
  for (const [nome, valor] of request.headers.entries()) {
    const minusculo = nome.toLowerCase();
    if (CABECALHOS_ENTRADA_BLOQUEADOS.has(minusculo)) continue;
    if (!ehUpgradeHub && (minusculo === 'upgrade' || minusculo === 'connection')) continue;
    saida.append(nome, valor);
  }
  saida.set('Origin', url.origin);
  saida.set(CABECALHO_PROXY, segredo);
  const ipCliente = request.headers.get('cf-connecting-ip')?.trim();
  if (ipCliente && ipCliente.length <= 64 && !/[\r\n]/.test(ipCliente)) {
    saida.set(CABECALHO_IP_CLIENTE, ipCliente);
  }
  return saida;
}

function ehRedirecionamentoOAuthPermitido(pathname, status, location, origemAtual) {
  if ((status !== 302 && status !== 303) || !location || /[\r\n]/.test(location)) {
    return false;
  }

  const relativoSeguro =
    location.startsWith('/') && !location.startsWith('//') && !location.includes('\\');

  if (pathname === '/auth/google/callback') {
    if (relativoSeguro) return true;
    try {
      return new URL(location).origin === origemAtual;
    } catch {
      return false;
    }
  }

  if (pathname === '/auth/google') {
    if (relativoSeguro) return true;
    try {
      const destino = new URL(location);
      return destino.protocol === 'https:' && !destino.username && !destino.password;
    } catch {
      return false;
    }
  }

  return false;
}

function construirCabecalhosSaida(origem) {
  const saida = new Headers();
  for (const [nome, valor] of origem.entries()) {
    const minusculo = nome.toLowerCase();
    if (CABECALHOS_SAIDA_BLOQUEADOS.has(minusculo) || minusculo === 'set-cookie') continue;
    saida.append(nome, valor);
  }
  const cookies = typeof origem.getSetCookie === 'function' ? origem.getSetCookie() : [];
  if (cookies.length > 0) {
    for (const cookie of cookies) saida.append('Set-Cookie', cookie);
  } else {
    const cookieUnico = origem.get('set-cookie');
    if (cookieUnico) saida.append('Set-Cookie', cookieUnico);
  }
  for (const [nome, valor] of Object.entries(CABECALHOS_SEGURANCA_API)) {
    saida.set(nome, valor);
  }
  return saida;
}

export function criarManipuladorProxy(fetchExterno = fetch) {
  return async function fetchProxy(request, env) {
    const url = new URL(request.url);

    if (!ehRotaReservada(url.pathname)) {
      if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
        return env.ASSETS.fetch(request);
      }
      return new Response('Recurso não encontrado.', {
        status: 404,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    if (caminhoSuspeito(request.url)) {
      return respostaJson(400, { erro: 'Caminho inválido.' });
    }

    if (url.searchParams.has('access_token')) {
      return respostaJson(401, { erro: 'Credencial na URL não permitida.' });
    }

    const origemCabecalho = request.headers.get('origin');
    const ehHub = url.pathname === '/hub' || url.pathname.startsWith('/hub/');
    const ehAuth = url.pathname === '/auth' || url.pathname.startsWith('/auth/');
    const temCookieSessao = possuiCookieSessao(request.headers.get('cookie'));
    if (origemCabecalho && origemCabecalho !== url.origin && (ehAuth || ehHub || temCookieSessao)) {
      return respostaJson(403, { erro: 'Origem não autorizada.' });
    }

    const ehUpgrade = request.headers.get('upgrade')?.toLowerCase() === 'websocket';
    if (ehUpgrade && !ehHub) {
      return respostaJson(400, { erro: 'Upgrade WebSocket permitido apenas nas rotas de hub.' });
    }

    const origemApi = resolverOrigemApi(env);
    const segredo = resolverSegredoProxy(env);
    if (!origemApi || !segredo) {
      return respostaJson(503, { erro: 'Serviço indisponível neste ambiente.' });
    }

    const urlDestino = new URL(url.pathname + url.search, origemApi);
    if (urlDestino.origin !== origemApi.origin) {
      return respostaJson(400, { erro: 'Destino inválido.' });
    }

    const cabecalhos = construirCabecalhosEntrada(request, url, segredo, ehUpgrade && ehHub);
    const temCorpo = !['GET', 'HEAD'].includes(request.method.toUpperCase());

    let respostaUpstream;
    try {
      respostaUpstream = await fetchExterno(urlDestino.toString(), {
        method: request.method,
        headers: cabecalhos,
        ...(temCorpo ? { body: request.body, duplex: 'half' } : {}),
        redirect: 'manual',
      });
    } catch {
      return respostaJson(503, { erro: 'Serviço temporariamente indisponível.' });
    }

    if (respostaUpstream.status === 101) {
      return respostaUpstream;
    }

    if (
      respostaUpstream.status >= 300 &&
      respostaUpstream.status < 400 &&
      respostaUpstream.status !== 304
    ) {
      const location = respostaUpstream.headers.get('location');
      if (
        !ehRedirecionamentoOAuthPermitido(
          url.pathname,
          respostaUpstream.status,
          location,
          url.origin,
        )
      ) {
        return respostaJson(502, { erro: 'Redirecionamento da origem bloqueado.' });
      }
      return new Response(null, {
        status: respostaUpstream.status,
        statusText: respostaUpstream.statusText,
        headers: construirCabecalhosSaida(respostaUpstream.headers),
      });
    }

    const semCorpo = respostaUpstream.status === 204 || respostaUpstream.status === 304;
    return new Response(semCorpo ? null : respostaUpstream.body, {
      status: respostaUpstream.status,
      statusText: respostaUpstream.statusText,
      headers: construirCabecalhosSaida(respostaUpstream.headers),
    });
  };
}

export default {
  fetch: criarManipuladorProxy(),
};
