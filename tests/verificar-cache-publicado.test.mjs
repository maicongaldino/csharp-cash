import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  validarCache,
  listarBundles,
  verificarCachePublicado,
} from '../tools/publicacao/verificar-cache-publicado.mjs';
import { gerarHeaders } from '../tools/publicacao/cache-cloudflare.mjs';
import {
  HEADERS_SEGURANCA,
  validarHeadersSeguranca,
} from '../tools/publicacao/headers-seguranca.mjs';

test('CachePublicado_QuandoRevalidacaoCorreta_DeveAceitar', () => {
  assert.doesNotThrow(() => validarCache('public, max-age=0, must-revalidate', false));
  assert.doesNotThrow(() => validarCache('public, max-age=31536000, immutable', true));
});

test('CachePublicado_QuandoDiretivasConflitam_DeveRejeitar', () => {
  for (const valor of [
    null,
    'max-age=31536000, immutable',
    'max-age=0, must-revalidate, max-age=31536000',
    'max-age=0',
  ]) {
    assert.throws(() => validarCache(valor, false), /incompatível/);
  }
  for (const valor of [
    'max-age=31536000',
    'max-age=31536000, immutable, no-cache',
    'max-age=0, max-age=31536000, immutable',
  ]) {
    assert.throws(() => validarCache(valor, true), /incompatível/);
  }
});

test('CachePublicado_QuandoGerarHeaders_DeveConferirSomenteBundlesComFingerprint', () => {
  const headers = gerarHeaders([
    'main-ABCD2345.js',
    'styles-HGFEDCBA.css',
    'ngsw-worker.js',
    'sqlite3.wasm',
  ]);
  assert.deepEqual(listarBundles(headers), ['main-ABCD2345.js', 'styles-HGFEDCBA.css']);
});

async function candidato(t) {
  const pasta = await mkdtemp(join(tmpdir(), 'cash-http-'));
  t.after(() => rm(pasta, { recursive: true, force: true }));
  const arquivos = [
    'index.html',
    'ngsw.json',
    'ngsw-worker.js',
    'manifest.webmanifest',
    'metadados-build.json',
    'assets/sqlite/vendor/sqlite3.wasm',
    'main-ABCD2345.js',
  ];
  await mkdir(join(pasta, 'assets/sqlite/vendor'), { recursive: true });
  for (const nome of arquivos) await writeFile(join(pasta, nome), nome);
  await writeFile(join(pasta, '_headers'), gerarHeaders(arquivos));
  return pasta;
}

const responder = (nome, imutavel = false) => ({
  ok: true,
  status: 200,
  bytes: Buffer.from(nome),
  headers: new Headers({
    ...HEADERS_SEGURANCA,
    'cache-control': imutavel
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=0, must-revalidate',
    'content-type': nome.endsWith('.wasm') ? 'application/wasm' : 'text/plain',
  }),
});

test('Publicacao_QuandoVerificar_DeveConsultarCadaRecursoUmaVezEAcessarRotaComoNavegacao', async (t) => {
  const pasta = await candidato(t);
  const chamadas = [];
  await verificarCachePublicado('https://exemplo.invalid', pasta, {
    obter: async (url) => {
      chamadas.push(url.pathname);
      const nome = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      return responder(nome, nome.endsWith('.js') && nome !== 'ngsw-worker.js');
    },
    navegar: async (url) => {
      chamadas.push('navigate:' + url.pathname);
      return responder('index.html');
    },
  });
  assert.deepEqual(chamadas, [
    '/',
    'navigate:/dashboard',
    '/ngsw.json',
    '/ngsw-worker.js',
    '/manifest.webmanifest',
    '/metadados-build.json',
    '/assets/sqlite/vendor/sqlite3.wasm',
    '/main-ABCD2345.js',
  ]);
});

test('Publicacao_QuandoRotaDiretaDivergir_DeveRejeitarAposTentativas', async (t) => {
  const pasta = await candidato(t);
  let tentativas = 0;
  await assert.rejects(
    verificarCachePublicado('https://exemplo.invalid', pasta, {
      obter: async () => responder('index.html'),
      navegar: async () => {
        tentativas++;
        return responder('errado');
      },
      esperar: async () => {},
    }),
    /dashboard/,
  );
  assert.equal(tentativas, 6);
});

test('CachePublicado_QuandoNaoPublicoOuNoStore_DeveRejeitar', () => {
  for (const valor of [
    'max-age=0, must-revalidate',
    'private, max-age=0, must-revalidate',
    'public, max-age=0, must-revalidate, no-store',
  ]) {
    assert.throws(() => validarCache(valor, false), /incompatível/);
  }
});

test('SegurancaPublicada_QuandoAusenteOuEnfraquecida_DeveRejeitar', () => {
  const headers = new Headers(HEADERS_SEGURANCA);
  assert.doesNotThrow(() => validarHeadersSeguranca(headers));
  headers.set('Content-Security-Policy', 'default-src *');
  assert.throws(() => validarHeadersSeguranca(headers), /Content-Security-Policy/);
  headers.set('Content-Security-Policy', HEADERS_SEGURANCA['Content-Security-Policy']);
  headers.delete('X-Frame-Options');
  assert.throws(() => validarHeadersSeguranca(headers), /X-Frame-Options/);
});
