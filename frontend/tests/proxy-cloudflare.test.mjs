import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  criarManipuladorProxy,
  ehRotaReservada,
} from '../tools/publicacao/wrangler/proxy-worker.mjs';

const SEGREDO = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const ENV_ATIVO = {
  CASH_API_ORIGEM: 'https://api.northflank.invalid/',
  CASH_PROXY_SEGREDO: SEGREDO,
  ASSETS: {
    fetch: async (req) => new Response('SPA:' + new URL(req.url).pathname, { status: 200 }),
  },
};

test('Proxy_QuandoRotaSpaOuAsset_DeveEncaminharAosAssetsSemChamarApi', async () => {
  let apiChamada = false;
  const proxy = criarManipuladorProxy(async () => {
    apiChamada = true;
    return new Response('nao');
  });

  for (const rota of ['/', '/dashboard', '/entrar', '/recuperar-acesso', '/main-ABCD2345.js']) {
    assert.equal(ehRotaReservada(rota), false);
    const resposta = await proxy(new Request('https://app.cash.invalid' + rota), ENV_ATIVO);
    assert.equal(resposta.status, 200);
    assert.equal(await resposta.text(), 'SPA:' + rota);
  }
  assert.equal(apiChamada, false);
});

test('Proxy_QuandoAmbienteSemOrigemOuSegredo_DeveRetornar503SemVazarDetalhes', async () => {
  const proxy = criarManipuladorProxy(async () => {
    throw new Error('Não deve chamar upstream');
  });
  const resposta = await proxy(new Request('https://app.cash.invalid/api/sessao/'), {});
  assert.equal(resposta.status, 503);
  assert.equal(resposta.headers.get('cache-control'), 'no-store');
  assert.equal(resposta.headers.get('x-content-type-options'), 'nosniff');
});

test('Proxy_QuandoEncaminhaApiEAuth_DeveRemoverHeadersForjadosInjetarProvaEPreservarCookies', async () => {
  let capturado;
  const proxy = criarManipuladorProxy(async (url, init) => {
    capturado = { url, init };
    const headers = new Headers({
      'Content-Type': 'application/json',
      ETag: '"rev-1"',
      'X-Cash-Proxy': 'vazamento-indevido',
      Server: 'interno',
    });
    headers.append(
      'Set-Cookie',
      '__Host-cash-session=opaco; Secure; HttpOnly; SameSite=Lax; Path=/',
    );
    headers.append('Set-Cookie', 'XSRF-TOKEN=csrf123; Secure; SameSite=Strict; Path=/');
    return new Response('{"usuario":"u1"}', { status: 200, headers });
  });

  const requisicao = new Request('https://app.cash.invalid/api/v1/cadastros?pagina=1', {
    method: 'POST',
    headers: {
      Cookie: '__Host-cash-session=sessao',
      'X-Cash-Proxy': 'forjado-pelo-cliente',
      'X-Forwarded-For': '10.0.0.1',
      'X-Forwarded-Host': 'atacante.invalid',
      'X-XSRF-TOKEN': 'csrf123',
      'Content-Type': 'application/json',
      Origin: 'https://app.cash.invalid',
    },
    body: '{"ok":true}',
  });

  const resposta = await proxy(requisicao, ENV_ATIVO);
  assert.equal(resposta.status, 200);
  assert.equal(capturado.url, 'https://api.northflank.invalid/api/v1/cadastros?pagina=1');
  assert.equal(capturado.init.redirect, 'manual');
  assert.equal(capturado.init.headers.get('x-cash-proxy'), SEGREDO);
  assert.equal(capturado.init.headers.get('x-forwarded-for'), null);
  assert.equal(capturado.init.headers.get('x-forwarded-host'), null);
  assert.equal(capturado.init.headers.get('x-xsrf-token'), 'csrf123');
  assert.equal(capturado.init.headers.get('origin'), 'https://app.cash.invalid');

  assert.equal(resposta.headers.get('cache-control'), 'no-store');
  assert.equal(resposta.headers.get('etag'), '"rev-1"');
  assert.equal(resposta.headers.get('x-cash-proxy'), null);
  assert.equal(resposta.headers.get('server'), null);
  const cookies = resposta.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  assert.ok(cookies.some((c) => c.startsWith('__Host-cash-session=')));
  assert.ok(cookies.some((c) => c.startsWith('XSRF-TOKEN=')));
});

test('Proxy_QuandoCaminhoSuspeitoOuAccessTokenNaQueryOuOrigemExterna_DeveRejeitar', async () => {
  let apiChamada = false;
  const proxy = criarManipuladorProxy(async () => {
    apiChamada = true;
    return new Response('nao');
  });

  const barraCodificada = await proxy(
    new Request('https://app.cash.invalid/api/v1/%2fsegredo'),
    ENV_ATIVO,
  );
  assert.equal(barraCodificada.status, 400);

  const barraDupla = await proxy(
    new Request('https://app.cash.invalid/api//v1/cadastros'),
    ENV_ATIVO,
  );
  assert.equal(barraDupla.status, 400);

  const tokenQuery = await proxy(
    new Request('https://app.cash.invalid/hub/avisos?access_token=jwt-vazado'),
    ENV_ATIVO,
  );
  assert.equal(tokenQuery.status, 401);

  for (const rota of [
    'entrar',
    'registrar',
    'recuperar-senha',
    'confirmar-email',
    'reenviar-confirmacao',
    'redefinir-senha',
  ]) {
    const origemCruzada = await proxy(
      new Request('https://app.cash.invalid/auth/' + rota, {
        method: 'POST',
        headers: { Origin: 'https://externo.invalid' },
      }),
      ENV_ATIVO,
    );
    assert.equal(origemCruzada.status, 403);
  }

  const upgradeForaHub = await proxy(
    new Request('https://app.cash.invalid/api/v1/cadastros', {
      headers: { Upgrade: 'websocket', Connection: 'Upgrade' },
    }),
    ENV_ATIVO,
  );
  assert.equal(upgradeForaHub.status, 400);
  assert.equal(apiChamada, false);
});

test('Proxy_QuandoUpstreamRetornaRedirect_DeveBloquearSemSeguir', async () => {
  const proxy = criarManipuladorProxy(
    async () =>
      new Response(null, {
        status: 302,
        headers: { Location: 'https://interno.local/segredo' },
      }),
  );
  const resposta = await proxy(new Request('https://app.cash.invalid/api/v1/cadastros'), ENV_ATIVO);
  assert.equal(resposta.status, 502);
  assert.equal(resposta.headers.get('location'), null);
  assert.equal(resposta.headers.get('cache-control'), 'no-store');
});

test('Proxy_QuandoUpgradeWebSocketNoHub_DevePreservarCabecalhosE101', async () => {
  let capturado;
  const resposta101 = { status: 101, webSocket: {} };
  const proxy = criarManipuladorProxy(async (url, init) => {
    capturado = { url, init };
    return resposta101;
  });

  const resposta = await proxy(
    new Request('https://app.cash.invalid/hub/avisos', {
      headers: {
        Upgrade: 'websocket',
        Connection: 'Upgrade',
        Origin: 'https://app.cash.invalid',
        Cookie: '__Host-cash-session=sessao',
      },
    }),
    ENV_ATIVO,
  );
  assert.equal(resposta, resposta101);
  assert.equal(capturado.url, 'https://api.northflank.invalid/hub/avisos');
  assert.equal(capturado.init.headers.get('upgrade'), 'websocket');
  assert.equal(capturado.init.headers.get('x-cash-proxy'), SEGREDO);
});

test('Proxy_QuandoUpstreamRetorna304_DevePreservarETagSemCorpo', async () => {
  const proxy = criarManipuladorProxy(
    async () => new Response(null, { status: 304, headers: { ETag: '"g-1"' } }),
  );
  const resposta = await proxy(
    new Request('https://app.cash.invalid/api/v1/cadastros', {
      headers: { 'If-None-Match': '"g-1"' },
    }),
    ENV_ATIVO,
  );
  assert.equal(resposta.status, 304);
  assert.equal(resposta.headers.get('etag'), '"g-1"');
  assert.equal(resposta.headers.get('cache-control'), 'no-store');
});

test('Proxy_QuandoOAuthGoogleERedirectSeguro_DevePermitir302EPropagarIpConfiavel', async () => {
  let headersCapturados;
  const proxy = criarManipuladorProxy(async (url, init) => {
    headersCapturados = init.headers;
    if (url.includes('/auth/google/callback')) {
      const headers = new Headers({ Location: '/dashboard' });
      headers.append(
        'Set-Cookie',
        '__Host-cash-session=opaco; Secure; HttpOnly; SameSite=Lax; Path=/',
      );
      return new Response(null, { status: 302, headers });
    }
    return new Response(null, {
      status: 302,
      headers: { Location: 'https://auth.example.invalid/auth/v1/authorize?provider=google' },
    });
  });

  const inicio = await proxy(
    new Request('https://app.cash.invalid/auth/google', {
      headers: {
        'CF-Connecting-IP': '198.51.100.7',
        'X-Cash-Client-Ip': '10.0.0.99',
      },
    }),
    ENV_ATIVO,
  );
  assert.equal(inicio.status, 302);
  assert.equal(
    inicio.headers.get('location'),
    'https://auth.example.invalid/auth/v1/authorize?provider=google',
  );
  assert.equal(headersCapturados.get('x-cash-client-ip'), '198.51.100.7');

  const callback = await proxy(
    new Request('https://app.cash.invalid/auth/google/callback?code=abc&fluxo=xyz'),
    ENV_ATIVO,
  );
  assert.equal(callback.status, 302);
  assert.equal(callback.headers.get('location'), '/dashboard');
  assert.ok(callback.headers.getSetCookie().some((c) => c.startsWith('__Host-cash-session=')));

  const proxyOpenRedirect = criarManipuladorProxy(
    async () =>
      new Response(null, {
        status: 302,
        headers: { Location: 'https://externo.invalid/phishing' },
      }),
  );
  const bloqueado = await proxyOpenRedirect(
    new Request('https://app.cash.invalid/auth/google/callback?code=abc&fluxo=xyz'),
    ENV_ATIVO,
  );
  assert.equal(bloqueado.status, 502);
});
