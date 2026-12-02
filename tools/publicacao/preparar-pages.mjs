import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir, stat, lstat } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const BASE = '/csharp-cash/';

export async function prepararPages(pasta) {
  const raiz = resolve(pasta);
  async function verificarLinks(diretorio) {
    for (const item of await readdir(diretorio, { withFileTypes: true })) {
      const caminho = resolve(diretorio, item.name);
      if (item.isSymbolicLink()) throw new Error('Link simbólico não permitido no artefato.');
      if (item.isDirectory()) await verificarLinks(caminho);
      else if (!item.isFile()) throw new Error('Entrada não regular no artefato.');
    }
  }

  if (!(await lstat(raiz)).isDirectory()) throw new Error('Raiz do artefato inválida.');
  await verificarLinks(raiz);
  const index = await readFile(resolve(raiz, 'index.html'));
  if (!index.toString('utf8').includes('<base href="' + BASE + '">')) {
    throw new Error('Base href incompatível com GitHub Pages.');
  }

  const manifesto = JSON.parse(await readFile(resolve(raiz, 'ngsw.json'), 'utf8'));
  if (manifesto.index !== BASE + 'index.html') {
    throw new Error('Índice do Service Worker incompatível com a base.');
  }

  const pwa = JSON.parse(await readFile(resolve(raiz, 'manifest.webmanifest'), 'utf8'));
  for (const chave of ['scope', 'start_url']) {
    const url = new URL(pwa[chave], 'https://exemplo.invalid' + BASE);
    if (url.origin !== 'https://exemplo.invalid' || url.pathname !== BASE || url.search || url.hash) {
      throw new Error('Escopo ou início da PWA incompatível.');
    }
  }

  const hashes = Object.entries(manifesto.hashTable ?? {});
  if (!hashes.some(([url]) => url === BASE + 'index.html') ||
      !hashes.some(([url]) => url.endsWith('/sqlite3.wasm'))) {
    throw new Error('Manifesto sem arquivos essenciais.');
  }

  for (const [url, hash] of hashes) {
    if (!url.startsWith(BASE)) throw new Error('Recurso fora da base: ' + url);
    const caminho = resolve(raiz, decodeURIComponent(url.slice(BASE.length)));
    if (!caminho.startsWith(raiz + sep)) throw new Error('Caminho inválido: ' + url);
    const bytes = await readFile(caminho);
    const calculado = createHash('sha1').update(bytes).digest('hex');
    if (calculado !== hash) throw new Error('Integridade inválida: ' + url);
  }

  for (const nome of ['ngsw-worker.js', 'assets/sqlite/vendor/sqlite3.wasm', 'assets/sqlite/vendor/index.mjs']) {
    if (!(await stat(resolve(raiz, nome))).isFile()) throw new Error('Recurso ausente: ' + nome);
  }

  // GitHub Pages entrega 404.html em acessos diretos a rotas da SPA.
  // Copiar o HTML sem modificar o índice mantém seus hashes e a URL original.
  await writeFile(resolve(raiz, '404.html'), index);
  await writeFile(resolve(raiz, '.nojekyll'), '');
  const arquivos = [];

  async function listar(pastaAtual) {
    for (const item of await readdir(pastaAtual, { withFileTypes: true })) {
      const caminho = resolve(pastaAtual, item.name);
      if (item.isSymbolicLink()) throw new Error('Link simbólico não permitido no artefato.');
      if (item.isDirectory()) await listar(caminho);
      else if (item.isFile() && caminho !== resolve(raiz, 'SHA256SUMS.txt')) {
        const nome = relative(raiz, caminho).split(sep).join('/');
        if (/\.(?:db|sqlite|sqlite3|env|pem|key|map|db-wal|db-shm|db-journal|sqlite-wal|sqlite-shm|sqlite3-wal|sqlite3-shm)$/i.test(nome) || /(?:^|\/)\.env(?:\.|$)/i.test(nome)) {
          throw new Error('Arquivo não permitido no artefato: ' + nome);
        }
        if (/[\r\n]/.test(nome)) throw new Error('Nome de arquivo inválido.');
        arquivos.push([nome, createHash('sha256').update(await readFile(caminho)).digest('hex')]);
      }
    }
  }

  await listar(raiz);
  arquivos.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  await writeFile(resolve(raiz, 'SHA256SUMS.txt'), arquivos.map(([nome, hash]) => hash + '  ' + nome).join('\n') + '\n');
  return arquivos.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const total = await prepararPages('dist/csharp-cash-subdiretorio');
  console.log('Artefato Pages preparado: ' + total + ' arquivos, sem publicação.');
}
