import { readFile } from 'node:fs/promises';
import { get } from 'node:https';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as aguardar } from 'node:timers/promises';
import { validarHeadersSeguranca } from './headers-seguranca.mjs';

export function validarCache(valor, imutavel) {
  const diretivas = (valor ?? '')
    .toLowerCase()
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const idades = diretivas.filter((item) => /^max-age\s*=/.test(item));
  const idade = imutavel ? 'max-age=31536000' : 'max-age=0';
  if (
    !diretivas.includes('public') ||
    diretivas.includes('private') ||
    diretivas.includes('no-store') ||
    idades.length !== 1 ||
    idades[0] !== idade ||
    diretivas.includes('immutable') !== imutavel ||
    (!imutavel && !diretivas.includes('must-revalidate')) ||
    (imutavel &&
      ['no-cache', 'no-store', 'private', 'must-revalidate'].some((item) =>
        diretivas.includes(item),
      ))
  ) {
    throw new Error('Cache-Control incompatível: ' + (valor ?? '(ausente)'));
  }
}

export function listarBundles(headers) {
  return headers
    .split(/\r?\n/)
    .filter((linha) => /^\/[a-zA-Z][a-zA-Z0-9_-]*-[A-Z2-7]{8}\.(js|css)$/.test(linha))
    .map((linha) => linha.slice(1));
}

// Cloudflare trata navegação SPA de forma distinta de fetch de recurso.
function obterNavegacao(url) {
  return new Promise((resolve, reject) => {
    const req = get(
      url,
      {
        headers: {
          'Sec-Fetch-Mode': 'navigate',
          'Cache-Control': 'no-cache',
          'User-Agent': 'CASH-GitHub-Actions/1.0',
        },
        signal: AbortSignal.timeout(10000),
      },
      (res) => {
        const partes = [];
        res.on('data', (parte) => partes.push(parte));
        res.on('error', reject);
        res.on('end', () =>
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            bytes: Buffer.concat(partes),
            headers: new Headers(res.headers),
          }),
        );
      },
    );
    req.on('error', reject);
  });
}

async function obterRecurso(url) {
  const resposta = await fetch(url, {
    redirect: 'error',
    headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'CASH-GitHub-Actions/1.0' },
    signal: AbortSignal.timeout(10000),
  });
  return {
    ok: resposta.ok,
    status: resposta.status,
    bytes: Buffer.from(await resposta.arrayBuffer()),
    headers: resposta.headers,
  };
}

export async function verificarCachePublicado(
  endereco,
  pasta,
  { obter = obterRecurso, navegar = obterNavegacao, esperar = aguardar } = {},
) {
  const origem = new URL(endereco);
  if (
    origem.protocol !== 'https:' ||
    origem.pathname !== '/' ||
    origem.search ||
    origem.hash ||
    origem.username ||
    origem.password
  ) {
    throw new Error('Origem HTTPS inválida.');
  }
  const headers = await readFile(resolve(pasta, '_headers'), 'utf8');
  const bundles = listarBundles(headers);
  if (bundles.length === 0) throw new Error('Nenhum bundle imutável no candidato.');
  const recursos = [
    ['/', 'index.html', false],
    ['/dashboard', 'index.html', null],
    ['/ngsw.json', 'ngsw.json', false],
    ['/ngsw-worker.js', 'ngsw-worker.js', false],
    ['/manifest.webmanifest', 'manifest.webmanifest', false],
    ['/metadados-build.json', 'metadados-build.json', false],
    ['/assets/sqlite/vendor/sqlite3.wasm', 'assets/sqlite/vendor/sqlite3.wasm', false],
    ...bundles.map((nome) => ['/' + nome, nome, true]),
  ];
  for (const [rota, nome, imutavel] of recursos) {
    const esperado = await readFile(resolve(pasta, nome));
    let falha;
    for (let tentativa = 0; tentativa < 6; tentativa++) {
      try {
        const resposta = await (imutavel === null ? navegar : obter)(new URL(rota, origem));
        if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
        if (!resposta.bytes.equals(esperado)) throw new Error('Conteúdo diferente do candidato.');
        validarHeadersSeguranca(resposta.headers);
        // A rota SPA verifica navegação e bytes; o cache do HTML é conferido na raiz.
        if (imutavel !== null) validarCache(resposta.headers.get('cache-control'), imutavel);
        if (
          nome.endsWith('.wasm') &&
          !/^application\/wasm(?:;|$)/i.test(resposta.headers.get('content-type') ?? '')
        ) {
          throw new Error('Content-Type WASM inválido.');
        }
        falha = undefined;
        break;
      } catch (erro) {
        falha = erro;
        if (tentativa < 5) await esperar(3000);
      }
    }
    if (falha) throw new Error('Falha de verificação em ' + rota, { cause: falha });
    console.log(
      (imutavel === null
        ? 'Navegação SPA e conteúdo verificados: '
        : 'Cache e conteúdo verificados: ') + rota,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await verificarCachePublicado(process.argv[2], process.argv[3]);
}
