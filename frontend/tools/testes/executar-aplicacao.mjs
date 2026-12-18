import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, extname, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { resolverNavegador } from './navegador.mjs';
import { criarAuditoriaAcessibilidade } from './auditar-acessibilidade.mjs';
import assert from 'node:assert/strict';
import { criarBancoDemonstracao } from './dados-demonstracao.mjs';
import { lerOpcoesBenchmark, medirHistorico } from './benchmark-historico.mjs';
import { HEADERS_SEGURANCA } from '../publicacao/headers-seguranca.mjs';
import { setTimeout as aguardar } from 'node:timers/promises';
import { conectar as conectarCdp, avaliar, esperar } from './cdp.mjs';
import { executarDemonstracao } from './executar-demonstracao.mjs';
import { executarJornadas } from './executar-jornadas.mjs';

const versaoEsperada =
  'v' + JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8')).version;
const benchmarkHistorico = lerOpcoesBenchmark(process.argv.slice(2));
const demonstracao = process.argv.includes('--demonstracao');
const gerarCapturas = demonstracao && !process.argv.includes('--sem-capturas');
const auditarAxe = process.argv.includes('--axe');
const pastaCapturasRelease = process.env.CASH_CAPTURAS_RELEASE;
if (pastaCapturasRelease && (!gerarCapturas || benchmarkHistorico)) {
  throw new Error('Capturas da release exigem o modo demonstração com imagens.');
}
if (auditarAxe && !demonstracao) throw new Error('Use --demonstracao --axe com dados fictícios.');
const auditoria = auditarAxe ? await criarAuditoriaAcessibilidade() : null;
const base = '/';
const pasta = resolve('dist/csharp-cash');
const buildEsperado = JSON.parse(await readFile(resolve(pasta, 'metadados-build.json'), 'utf8'));
if (process.env.GITHUB_ACTIONS === 'true') {
  const commit = pastaCapturasRelease ? process.env.CASH_COMMIT_BUILD : process.env.GITHUB_SHA;
  const execucao = pastaCapturasRelease
    ? process.env.CASH_EXECUCAO_BUILD
    : process.env.GITHUB_RUN_ID;
  assert.equal(buildEsperado.commit, commit, 'SHA do build incorreto');
  assert.equal(buildEsperado.execucao, execucao, 'Execução do build incorreta');
  assert.match(buildEsperado.tentativa, /^[1-9]\d*$/);
  assert.ok(Number.isFinite(Date.parse(buildEsperado.compiladoEm)), 'Data do build inválida');
}
const perfil = await mkdtemp(resolve(tmpdir(), 'cash-app-'));
const tipos = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const anterior = process.env.CASH_PWA_ANTERIOR;
if (anterior && (demonstracao || benchmarkHistorico || process.env.GITHUB_ACTIONS))
  throw new Error('Ensaio local exclusivo da jornada de atualização');
const estadoServidor = { offline: false, manifestoAtualizado: undefined };
const servidor = createServer(async (req, res) => {
  if (estadoServidor.offline) {
    res.destroy();
    return;
  }
  try {
    const caminho = new URL(req.url, 'http://localhost').pathname;
    if (!caminho.startsWith(base)) {
      res.writeHead(404).end();
      return;
    }
    const raiz = anterior && !estadoServidor.manifestoAtualizado ? resolve(anterior) : pasta;
    const arquivo = resolve(raiz, caminho.slice(base.length));
    if (arquivo !== raiz && !arquivo.startsWith(raiz + sep)) {
      res.writeHead(403).end();
      return;
    }
    const destino = extname(arquivo) ? arquivo : resolve(raiz, 'index.html');
    const bytes =
      !anterior && destino === resolve(pasta, 'ngsw.json') && estadoServidor.manifestoAtualizado
        ? estadoServidor.manifestoAtualizado
        : await readFile(destino);
    res.writeHead(200, {
      ...HEADERS_SEGURANCA,
      'Content-Type': tipos[extname(destino)] ?? 'application/octet-stream',
    });
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});

let navegador;
const sockets = [];
const diagnosticos = [];
function registrar(mensagem) {
  diagnosticos.push(mensagem);
  if (diagnosticos.length > 80) diagnosticos.shift();
}
const conectar = (alvo) => conectarCdp(alvo, sockets, registrar);

try {
  await new Promise((resolver, rejeitar) => {
    servidor.once('error', rejeitar);
    servidor.listen(0, '127.0.0.1', resolver);
  });
  const origem = 'http://127.0.0.1:' + servidor.address().port;
  const url = origem + base + 'planejamento';
  const executavel = resolverNavegador();
  console.log('Navegador de teste: ' + executavel);
  let erroNavegador;
  navegador = spawn(
    executavel,
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--user-data-dir=' + perfil,
      '--remote-debugging-port=0',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );
  navegador.once('error', (erro) => {
    erroNavegador = erro;
  });
  let porta;
  const limite = Date.now() + 90000;
  while (!porta && Date.now() < limite) {
    if (erroNavegador)
      throw new Error('Falha ao iniciar navegador: ' + erroNavegador.message, {
        cause: erroNavegador,
      });
    if (navegador.exitCode !== null || navegador.signalCode !== null) {
      throw new Error(
        'Navegador encerrou antes de iniciar: ' +
          executavel +
          ' (código ' +
          navegador.exitCode +
          ', sinal ' +
          navegador.signalCode +
          '). Confira CHROME_BIN e a instalação.',
      );
    }
    try {
      porta = (await readFile(resolve(perfil, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
    } catch {}
    if (!porta) await aguardar(200);
  }
  if (!porta) throw new Error('DevTools indisponível.');
  const endpoint = 'http://127.0.0.1:' + porta;
  const listar = async () => await (await fetch(endpoint + '/json/list')).json();
  const alvo = (await listar()).find((item) => item.type === 'page');
  const primeiro = await conectar(alvo);
  await primeiro('Page.navigate', { url });
  await esperar(
    primeiro,
    "!!document.querySelector('app-root') && document.readyState !== 'loading'",
    'HTML inicial indisponível',
  );
  assert.equal(
    await avaliar(primeiro, 'document.baseURI'),
    new URL('/', url).href,
    'Base efetiva da aplicação não aponta para a raiz',
  );
  if (demonstracao || benchmarkHistorico) {
    const arquivo = await criarBancoDemonstracao(perfil, benchmarkHistorico?.total ?? null);
    const navegar = async (rotulo) => {
      await esperar(primeiro, "!!document.querySelector('nav a')", 'Menu indisponível');
      await avaliar(
        primeiro,
        `Array.from(document.querySelectorAll('nav a')).find(a => a.getAttribute('aria-label') === ${JSON.stringify(rotulo)}).click()`,
      );
    };
    const restaurarDemonstracao = async (arquivo) => {
      await navegar('Configurações');
      await esperar(
        primeiro,
        "!!document.querySelector('.cash-configuracoes-abas')",
        'Ajustes indisponível',
      );
      await avaliar(
        primeiro,
        "document.querySelector('.cash-configuracoes-abas a[href$=restaurar-dados]').click()",
      );
      await esperar(
        primeiro,
        "document.querySelector('#arquivo-restauracao')?.checkVisibility()",
        'Restauração indisponível',
      );
      const documento = await primeiro('DOM.getDocument', { depth: 0 });
      const campo = await primeiro('DOM.querySelector', {
        nodeId: documento.root.nodeId,
        selector: '#arquivo-restauracao',
      });
      assert.ok(campo.nodeId);
      await primeiro('DOM.setFileInputFiles', { nodeId: campo.nodeId, files: [arquivo] });
      await esperar(
        primeiro,
        "!!document.querySelector('#restaurar-dados input[type=checkbox]')",
        'Confirmação ausente',
      );
      await avaliar(
        primeiro,
        "document.querySelector('#restaurar-dados input[type=checkbox]').click()",
      );
      await esperar(
        primeiro,
        "Array.from(document.querySelectorAll('app-configuracoes-page button')).some(b => b.textContent.trim() === 'Restaurar backup' && !b.disabled)",
        'Botão restaurar indisponível',
      );
      await avaliar(
        primeiro,
        "Array.from(document.querySelectorAll('app-configuracoes-page button')).find(b => b.textContent.trim() === 'Restaurar backup').click()",
      );
      await esperar(
        primeiro,
        "document.querySelector('app-configuracoes-page')?.innerText.includes('Banco restaurado. Cópia de segurança:')",
        'Demonstração não restaurada',
      );
    };
    await restaurarDemonstracao(arquivo);
    if (benchmarkHistorico) {
      const bytes = (await readFile(arquivo)).byteLength;
      assert.ok(bytes <= 32 * 1024 * 1024, 'Fixture excede limite de restauração.');
      await medirHistorico({
        comando: primeiro,
        avaliar: (expressao, timeout) => avaliar(primeiro, expressao, timeout),
        esperar: (expressao, descricao) => esperar(primeiro, expressao, descricao),
        navegar,
        opcoes: benchmarkHistorico,
        identidade: buildEsperado,
        bytes,
      });
    } else {
      await executarDemonstracao({
        primeiro,
        navegar,
        base,
        gerarCapturas,
        pastaCapturasRelease,
        restaurarHistorico: async () => {
          await restaurarDemonstracao(await criarBancoDemonstracao(perfil, null, true));
        },
        auditoria,
        versaoEsperada,
        buildEsperado,
      });
    }
  } else {
    await executarJornadas({
      primeiro,
      alvo,
      listar,
      conectar,
      origem,
      url,
      base,
      pasta,
      perfil,
      estadoServidor,
      versaoEsperada,
      buildEsperado,
    });
  }
} catch (erro) {
  console.error('Diagnóstico do Chrome:\\n' + diagnosticos.join('\\n'));
  throw erro;
} finally {
  for (const ws of sockets) ws.close();
  if (navegador && navegador.exitCode === null) {
    const fim = new Promise((resolver) => navegador.once('exit', resolver));
    navegador.kill();
    await fim;
  }
  servidor.close();
  await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
