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
  const raizAngular = resolve('dist/sqlite-spike');
  const tipos = { '.html': 'text/html; charset=utf-8', '.mjs': 'application/javascript', '.js': 'application/javascript', '.wasm': 'application/wasm' };
  let bloquearRede = false;
  servidor = createServer(async (req, res) => {
    if (bloquearRede) { res.destroy(); return; }
    try {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      const angular = pathname.startsWith('/cash-spike/');
      const base = angular ? raizAngular : raiz;
      const relativo = angular ? pathname.slice('/cash-spike/'.length) || 'index.html' : '.' + pathname;
      const caminho = resolve(base, relativo);
      if (!caminho.startsWith(base + sep) || !tipos[extname(caminho)]) { res.writeHead(404); res.end(); return; }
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
        const timeout = setTimeout(() => { ws.removeEventListener('message', receber); reject(new Error('Timeout CDP: ' + method)); }, 30000);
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
      await comando('Runtime.evaluate', { expression: 'window.spikeEncerrar()' });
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
      // A segunda página mantém a mesma origem e perfil, mas cria outro worker.
      const segunda = await comando('Target.createTarget', { url: url + '/index.html?sondar' });
      try {
        const alvos = await (await fetch('http://127.0.0.1:' + porta + '/json/list')).json();
        const alvo2 = alvos.find(x => x.id === segunda.targetId);
        if (!alvo2) throw new Error('Segunda aba não localizada');
        const ws2 = new WebSocket(alvo2.webSocketDebuggerUrl);
        try {
          await new Promise((resolve, reject) => { ws2.addEventListener('open', resolve, { once: true }); ws2.addEventListener('error', reject, { once: true }); });
          let sequencia = 0;
          const avaliar = () => new Promise((resolve, reject) => {
            const id = ++sequencia;
            const timeout = setTimeout(() => { ws2.removeEventListener('message', receber); reject(new Error('Timeout segunda aba')); }, 5000);
            function receber(evento) {
              const resposta = JSON.parse(evento.data);
              if (resposta.id !== id) return;
              clearTimeout(timeout);
              ws2.removeEventListener('message', receber);
              if (resposta.error) reject(new Error(JSON.stringify(resposta.error)));
              else resolve(resposta.result.result.value);
            }
            ws2.addEventListener('message', receber);
            ws2.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: "document.querySelector('#resultado')?.textContent ?? ''", returnByValue: true } }));
          });
          let resposta = '';
          const prazo = Date.now() + 60000;
          while (Date.now() < prazo) {
            resposta = await avaliar();
            if (resposta.startsWith('SPIKE_OK ') || resposta.startsWith('SPIKE_ERRO ')) break;
            await new Promise(resolve => setTimeout(resolve, 200));
          }
          if (!resposta.startsWith('SPIKE_OK ')) throw new Error('Segunda aba: ' + resposta);
          const dados = JSON.parse(resposta.slice(9));
          if (dados.dexie !== 10000 || !(dados.sqliteErro || dados.sqlite === 10000)) throw new Error('Sondagem divergente');
          console.log('ABAS ' + JSON.stringify(dados));
        } finally { ws2.close(); }
      } finally { await comando('Target.closeTarget', { targetId: segunda.targetId }); }
      bloquearRede = true;
      const offline = await comando('Runtime.evaluate', { expression: "window.spikeExecutar('offline')", awaitPromise: true, returnByValue: true });
      if (offline.result.value?.sqlite !== 10001 || offline.result.value?.dexie !== 10001) throw new Error('Escrita offline falhou: ' + JSON.stringify(offline));
      console.log('OFFLINE_ESCRITA ' + JSON.stringify(offline.result.value));
      await comando('Runtime.evaluate', { expression: 'window.spikeEncerrar()' });
      await comando('Page.navigate', { url: url + '/index.html?offline' });
      let resultadoOffline = '';
      const prazoOffline = Date.now() + 60000;
      while (Date.now() < prazoOffline) {
        const resposta = await comando('Runtime.evaluate', { expression: "location.search === '?offline' ? document.querySelector('#resultado')?.textContent ?? '' : ''", returnByValue: true });
        resultadoOffline = resposta.result.value ?? '';
        if (resultadoOffline.startsWith('SPIKE_OK ') || resultadoOffline.startsWith('SPIKE_ERRO ')) break;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      if (!resultadoOffline.startsWith('SPIKE_OK ')) throw new Error('Reload offline falhou: ' + resultadoOffline);
      console.log('OFFLINE_RELOAD ' + resultadoOffline);
      bloquearRede = false;
      const integridade = await comando('Runtime.evaluate', { expression: "window.spikeExecutar('integridade')", awaitPromise: true, returnByValue: true });
      if (integridade.result.value?.registros !== 10001 || !integridade.result.value?.restauracaoCompleta || !integridade.result.value?.rollbackSimulado) throw new Error('Integridade falhou: ' + JSON.stringify(integridade));
      console.log('INTEGRIDADE ' + JSON.stringify(integridade.result.value));
      await comando('Runtime.evaluate', { expression: 'window.spikeEncerrar()' });
      await comando('Page.navigate', { url: url + '/cash-spike/' });
      let angular = '';
      const prazoAngular = Date.now() + 60000;
      while (Date.now() < prazoAngular) {
        const resposta = await comando('Runtime.evaluate', { expression: "location.pathname === '/cash-spike/' ? document.querySelector('#resultado')?.textContent ?? document.body?.textContent ?? '' : ''", returnByValue: true });
        angular = resposta.result.value ?? '';
        if (angular.startsWith('ANGULAR_OK ') || angular.startsWith('ANGULAR_ERRO')) break;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      if (!angular.startsWith('ANGULAR_OK ')) throw new Error('Angular WASM falhou: ' + angular);
      console.log('ANGULAR ' + angular);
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
