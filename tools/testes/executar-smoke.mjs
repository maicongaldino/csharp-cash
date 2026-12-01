import { build } from 'esbuild';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const sqlite = process.argv.includes('--sqlite');
const perfil = await mkdtemp(join(tmpdir(), 'cash-smoke-'));
let servidor;
try {
  const bundle = await build({
    entryPoints: [sqlite ? 'tests/sqlite.smoke.ts' : 'tests/persistencia.smoke.ts'],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'esm',
    tsconfig: 'tsconfig.test.json',
  });
  const worker = sqlite ? await build({
    entryPoints: ['src/app/core/persistence/sqlite/sqlite.worker.ts'],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'esm',
  }) : null;
  servidor = createServer(async (req, res) => {
    if (sqlite && req.url === '/sqlite/worker.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.end(worker.outputFiles[0].contents);
      return;
    }
    if (sqlite && /^\/sqlite\/vendor\/[\w.-]+$/.test(req.url)) {
      try {
        const nome = req.url.split('/').pop();
        const bytes = await readFile(join('node_modules/@sqlite.org/sqlite-wasm/dist', nome));
        res.setHeader('Content-Type', nome.endsWith('.wasm') ? 'application/wasm' : 'application/javascript');
        res.end(bytes);
      } catch {
        res.writeHead(404).end();
      }
      return;
    }
    if (req.url === '/smoke.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.end(bundle.outputFiles[0].contents);
    } else {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><body>SMOKE_PENDENTE<script type="module" src="/smoke.js"></script></body>');
    }
  });
  await new Promise((resolve, reject) => {
    servidor.once('error', reject);
    servidor.listen(0, '127.0.0.1', resolve);
  });
  const url = 'http://127.0.0.1:' + servidor.address().port;
  const navegador = spawn(process.env.CHROME_BIN || 'google-chrome', [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + perfil, '--remote-debugging-port=0', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    const limite = Date.now() + 90000;
    let porta;
    while (!porta && Date.now() < limite) {
      if (navegador.exitCode !== null) throw new Error('Chrome encerrou antes de iniciar');
      try { porta = (await readFile(join(perfil, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; } catch {}
      if (!porta) await new Promise(resolve => setTimeout(resolve, 200));
    }
    if (!porta) throw new Error('Chrome não disponibilizou DevTools');
    const alvo = (await (await fetch('http://127.0.0.1:' + porta + '/json/list')).json()).find(x => x.type === 'page');
    const ws = new WebSocket(alvo.webSocketDebuggerUrl);
    try {
      await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
      let id = 0;
      const comando = (method, params = {}) => new Promise((resolve, reject) => {
        const atual = ++id;
        const timeout = setTimeout(() => { ws.removeEventListener('message', receber); reject(new Error('Timeout CDP: ' + method)); }, 5000);
        function receber(evento) {
          const resposta = JSON.parse(evento.data);
          if (resposta.id !== atual) return;
          clearTimeout(timeout);
          ws.removeEventListener('message', receber);
          if (resposta.error) reject(new Error(JSON.stringify(resposta.error)));
          else resolve(resposta.result);
        }
        ws.addEventListener('message', receber);
        ws.send(JSON.stringify({ id: atual, method, params }));
      });
      await comando('Page.navigate', { url });
      let resultado = '';
      const fim = Date.now() + 90000;
      while (Date.now() < fim) {
        const resposta = await comando('Runtime.evaluate', { expression: 'document.body?.textContent ?? ""', returnByValue: true });
        resultado = resposta.result.value ?? '';
        if (resultado.startsWith('SMOKE_OK') || resultado.startsWith('SMOKE_ERRO')) break;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      if (resultado !== 'SMOKE_OK') throw new Error('Smoke falhou: ' + resultado);
      console.log(sqlite ? 'Smoke SQLite WASM/OPFS: gravação, concorrência, rollback e reabertura aprovados.' : 'Smoke IndexedDB real: gravação, leitura, JSON e rollback aprovados.');
    } finally { ws.close(); }
  } finally {
    if (navegador.exitCode === null) {
      const encerrado = new Promise(resolve => navegador.once('exit', resolve));
      navegador.kill();
      await encerrado;
    }
  }
} finally {
  servidor?.close();
  await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
