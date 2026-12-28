import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as aguardar } from 'node:timers/promises';
import { verificarSimuladores } from './verificar-simuladores.mjs';
import { resolverNavegador } from './navegador.mjs';
import { criarAuditoriaAcessibilidade } from './auditar-acessibilidade.mjs';
import { criarDadosDemonstracao } from './dados-demonstracao.mjs';
import { lerOpcoesBenchmark, medirHistorico } from './benchmark-historico.mjs';
import { conectar as conectarCdp, avaliar, esperar, recarregar } from './cdp.mjs';
import { executarDemonstracao } from './executar-demonstracao.mjs';
import { executarJornadas } from './executar-jornadas.mjs';
import { autenticarNoNavegador, iniciarServidorTesteAutenticado } from './servidor-api-teste.mjs';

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
const anterior = process.env.CASH_PWA_ANTERIOR;
if (anterior && (demonstracao || benchmarkHistorico || process.env.GITHUB_ACTIONS))
  throw new Error('Ensaio local exclusivo da jornada de atualização');

const servidor = await iniciarServidorTesteAutenticado({
  pastaDist: pasta,
  pastaAnterior: anterior ?? null,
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
  const origem = servidor.origem;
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

  if (demonstracao || benchmarkHistorico) {
    const dadosIniciais = criarDadosDemonstracao(benchmarkHistorico?.total ?? null);
    servidor.carregarConta('conta-a@cash.invalid', dadosIniciais);
  }

  if (!demonstracao && !benchmarkHistorico) await verificarSimuladores(primeiro, origem);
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
  await autenticarNoNavegador(primeiro);

  const navegar = async (rotulo) => {
    await esperar(primeiro, "!!document.querySelector('nav a')", 'Menu indisponível');
    await avaliar(
      primeiro,
      `Array.from(document.querySelectorAll('nav a')).find(a => (a.getAttribute('aria-label') ?? a.getAttribute('title')) === ${JSON.stringify(rotulo)}).click()`,
    );
  };

  if (demonstracao || benchmarkHistorico) {
    if (benchmarkHistorico) {
      const dadosJson = JSON.stringify(criarDadosDemonstracao(benchmarkHistorico.total));
      const bytes = Buffer.byteLength(dadosJson, 'utf8');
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
          servidor.carregarConta('conta-a@cash.invalid', criarDadosDemonstracao(null, true));
          await recarregar(primeiro);
          await esperar(primeiro, "!!document.querySelector('nav a')", 'Histórico não recarregou');
        },
        auditoria,
        versaoEsperada,
        buildEsperado,
      });
    }
  } else {
    await navegar('Planejamento');
    await executarJornadas({
      primeiro,
      base,
      pasta,
      estadoServidor: servidor.estado,
      versaoEsperada,
      buildEsperado,
    });
  }
} catch (erro) {
  console.error('Diagnóstico do Chrome:\n' + diagnosticos.join('\n'));
  throw erro;
} finally {
  for (const ws of sockets) ws.close();
  if (navegador && navegador.exitCode === null) {
    const fim = new Promise((resolver) => navegador.once('exit', resolver));
    navegador.kill();
    await fim;
  }
  servidor.fechar();
  await rm(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
