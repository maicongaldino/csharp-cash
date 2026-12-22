import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const origem = 'https://candidato.invalid';
const essenciais = ['index.html', 'ngsw-worker.js', 'manifest.webmanifest', 'metadados-build.json'];

/** O Angular pode manter a sintaxe original quando inlineCritical está desativado. */
export function validarBaseHref(html) {
  const bases = [];
  let comentario = false;
  // Examinar o documento original, sem remover texto nem unir fragmentos de tags.
  for (const [token] of html.matchAll(/<!--(?:-?>)?|--!>|-->|<base(?=[\s/>])[^>]*>/gi)) {
    if (token.startsWith('<!--')) {
      if (comentario || token !== '<!--')
        throw new Error('Base href incompatível: comentário ambíguo.');
      comentario = true;
    } else if (token === '--!>') {
      if (comentario) throw new Error('Base href incompatível: comentário ambíguo.');
    } else if (token === '-->') {
      comentario = false;
    } else if (!comentario) {
      bases.push(token);
    }
  }
  if (
    comentario ||
    bases.length !== 1 ||
    !/^<base\s+href\s*=\s*(?:"\/"|'\/')\s*\/?>$/i.test(bases[0])
  ) {
    throw new Error('Base href incompatível com a raiz.');
  }
}

export async function validarPwaCandidato(pasta) {
  const raiz = resolve(pasta);
  if (!(await lstat(raiz)).isDirectory()) throw new Error('Raiz do candidato inválida.');
  async function lerRecurso(nome) {
    const caminho = resolve(raiz, nome);
    if (!caminho.startsWith(raiz + sep)) throw new Error('Caminho inválido: ' + nome);
    let atual = raiz;
    for (const parte of nome.split('/')) {
      atual = resolve(atual, parte);
      if ((await lstat(atual)).isSymbolicLink()) throw new Error('Link simbólico: ' + nome);
    }
    if (!(await lstat(caminho)).isFile()) throw new Error('Recurso inválido: ' + nome);
    return readFile(caminho);
  }
  const index = await lerRecurso('index.html');
  validarBaseHref(index.toString('utf8'));
  const ngsw = JSON.parse(await lerRecurso('ngsw.json'));
  const pwa = JSON.parse(await lerRecurso('manifest.webmanifest'));
  if (ngsw.index !== '/index.html') throw new Error('Índice do Service Worker incompatível.');
  for (const chave of ['scope', 'start_url']) {
    if (typeof pwa[chave] !== 'string' || !pwa[chave])
      throw new Error('Escopo ou início da PWA incompatível.');
    const url = new URL(pwa[chave], origem + '/');
    if (url.origin !== origem || url.pathname !== '/' || url.search || url.hash)
      throw new Error('Escopo ou início da PWA incompatível.');
  }
  const hashes = Object.entries(ngsw.hashTable ?? {});
  const prefetch = new Set(
    (ngsw.assetGroups ?? [])
      .filter((grupo) => grupo.installMode === 'prefetch')
      .flatMap((grupo) => grupo.urls ?? []),
  );
  for (const nome of essenciais) {
    await lerRecurso(nome);
    if (
      nome !== 'ngsw-worker.js' &&
      (!Object.hasOwn(ngsw.hashTable ?? {}, '/' + nome) || !prefetch.has('/' + nome))
    ) {
      throw new Error('Recurso essencial ausente do manifesto ou prefetch: ' + nome);
    }
  }
  for (const [url, hash] of hashes) {
    if (!url.startsWith('/') || url.startsWith('//') || /[?#\\]/.test(url))
      throw new Error('URL de recurso inválida: ' + url);
    if (/\.wasm$/i.test(url) || url.startsWith('/assets/sqlite/')) {
      throw new Error('Recurso SQLite/WASM legado presente no candidato: ' + url);
    }
    const nome = decodeURIComponent(url.slice(1));
    if (
      nome.split('/').some((parte) => !parte || parte === '.' || parte === '..') ||
      /[\\\r\n]/.test(nome)
    )
      throw new Error('Caminho inválido: ' + url);
    const bytes = await lerRecurso(nome);
    if (createHash('sha1').update(bytes).digest('hex') !== hash)
      throw new Error('Integridade inválida: ' + url);
  }
  return hashes.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw new Error('Informe a pasta do candidato.');
  console.log(
    'PWA do candidato validada: ' +
      (await validarPwaCandidato(process.argv[2])) +
      ' hashes conferidos.',
  );
}
