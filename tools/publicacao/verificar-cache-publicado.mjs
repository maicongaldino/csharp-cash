import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as aguardar } from 'node:timers/promises';

export function validarCache(valor, imutavel) {
  const diretivas = (valor ?? '').toLowerCase().split(',').map((item) => item.trim()).filter(Boolean);
  const idades = diretivas.filter((item) => /^max-age\s*=/.test(item));
  const idade = imutavel ? 'max-age=31536000' : 'max-age=0';
  if (idades.length !== 1 || idades[0] !== idade ||
      diretivas.includes('immutable') !== imutavel ||
      (!imutavel && !diretivas.includes('must-revalidate')) ||
      (imutavel && ['no-cache', 'no-store', 'private', 'must-revalidate'].some((item) => diretivas.includes(item)))) {
    throw new Error('Cache-Control incompatível: ' + (valor ?? '(ausente)'));
  }
}

export function listarBundles(headers) {
  return headers.split(/\r?\n/).filter((linha) => /^\/[a-zA-Z][a-zA-Z0-9_-]*-[A-Z2-7]{8}\.(js|css)$/.test(linha)).map((linha) => linha.slice(1));
}

export async function verificarCachePublicado(endereco, pasta) {
  const origem = new URL(endereco);
  if (origem.protocol !== 'https:' || origem.pathname !== '/' || origem.search || origem.hash || origem.username || origem.password) {
    throw new Error('Origem HTTPS inválida.');
  }
  const headers = await readFile(resolve(pasta, '_headers'), 'utf8');
  const bundles = listarBundles(headers);
  if (bundles.length === 0) throw new Error('Nenhum bundle imutável no candidato.');
  const recursos = [
    ['/', 'index.html', false],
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
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      try {
        const resposta = await fetch(new URL(rota, origem), {
          redirect: 'error',
          headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'CASH-GitHub-Actions/1.0' },
          signal: AbortSignal.timeout(10000),
        });
        if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
        const recebido = Buffer.from(await resposta.arrayBuffer());
        if (!recebido.equals(esperado)) throw new Error('Conteúdo diferente do candidato.');
        validarCache(resposta.headers.get('cache-control'), imutavel);
        if (nome.endsWith('.wasm') && !/^application\/wasm(?:;|$)/i.test(resposta.headers.get('content-type') ?? '')) {
          throw new Error('Content-Type WASM inválido.');
        }
        falha = undefined;
        break;
      } catch (erro) {
        falha = erro;
        if (tentativa < 2) await aguardar(2000);
      }
    }
    if (falha) throw new Error('Falha de verificação em ' + rota, { cause: falha });
    console.log('Cache e conteúdo verificados: ' + rota);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await verificarCachePublicado(process.argv[2], process.argv[3]);
}
