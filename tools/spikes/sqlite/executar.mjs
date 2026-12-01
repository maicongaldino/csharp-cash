import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, extname, sep } from 'node:path';
import { statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { spawn } from 'node:child_process';

const perfil = await mkdtemp(join(tmpdir(), 'cash-sqlite-spike-'));
let servidor;
try {
  const raiz = resolve('tools/spikes/sqlite');
  const tipos = { '.html': 'text/html; charset=utf-8', '.mjs': 'application/javascript', '.js': 'application/javascript', '.wasm': 'application/wasm' };
  servidor = createServer(async (req, res) => {
    try {
      const caminho = resolve(raiz, '.' + new URL(req.url, 'http://localhost').pathname);
      if (!caminho.startsWith(raiz + sep) || !tipos[extname(caminho)]) { res.writeHead(404); res.end(); return; }
      const conteudo = await readFile(caminho);
      res.setHeader('Content-Type', tipos[extname(caminho)]);
      res.end(conteudo);
    } catch { res.writeHead(404); res.end(); }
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
    const limite = Date.now() + 30000;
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
      await comando('Page.navigate', { url: url + '/index.html' });
      let resultado = '';
      const fim = Date.now() + 120000;
      while (Date.now() < fim) {
        const resposta = await comando('Runtime.evaluate', { expression: "document.querySelector('#resultado')?.textContent ?? ''", returnByValue: true });
        resultado = resposta.result.value ?? '';
        if (resultado.startsWith('SPIKE_OK') || resultado.startsWith('SPIKE_ERRO')) break;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      if (!resultado.startsWith('SPIKE_OK ')) throw new Error('Spike falhou: ' + resultado);
      console.log(resultado);
      await comando('Page.navigate', { url: url + '/index.html?reabrir' });
      const fimReload = Date.now() + 60000;
      let reabertura = '';
      while (Date.now() < fimReload) {
        const resposta = await comando('Runtime.evaluate', { expression: "location.search === '?reabrir' ? document.querySelector('#resultado')?.textContent ?? '' : ''", returnByValue: true });
        reabertura = resposta.result.value ?? '';
        if (reabertura.startsWith('SPIKE_ERRO') || reabertura.startsWith('SPIKE_OK')) break;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      if (!reabertura.startsWith('SPIKE_OK ')) throw new Error('Reload falhou: ' + reabertura);
      console.log('RELOAD ' + reabertura);
      for (const arquivo of ['index.mjs', 'sqlite3.wasm', 'dexie.mjs']) {
        const caminho = join(raiz, 'vendor', arquivo);
        const conteudo = await readFile(caminho);
        console.log('ASSET ' + arquivo + ' bytes=' + statSync(caminho).size + ' gzip=' + gzipSync(conteudo).length);
      }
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
