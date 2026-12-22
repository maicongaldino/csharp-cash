import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as aguardar } from 'node:timers/promises';
import { validarPwaCandidato } from '../../frontend/tools/publicacao/validar-pwa-candidato.mjs';
import { triarRollbackGit } from '../publicacao/validar-rollback.mjs';
import { criarDadosDemonstracao } from '../../frontend/tools/testes/dados-demonstracao.mjs';
import {
  SENHA_CONTA_TESTE,
  iniciarServidorTesteAutenticado,
} from '../../frontend/tools/testes/servidor-api-teste.mjs';
import { validarRetornoRollback, validarRetornoHomologado } from './retorno-rollback.mjs';
import { comHomologacoes } from '../publicacao/triar-rollback-homologado.mjs';

// Apenas WebDriver local (geckodriver, safaridriver ou chromedriver). Nunca aponta para produção.
const [navegador, porta, modoOuPasta = 'frontend/dist/csharp-cash', ...argumentos] =
  process.argv.slice(2);
const homologado = modoOuPasta === '--homologado';
if (
  !['firefox', 'safari', 'chrome'].includes(navegador) ||
  !/^\d{1,5}$/.test(porta ?? '') ||
  Number(porta) < 1 ||
  Number(porta) > 65535 ||
  (homologado ? argumentos.length !== 4 : argumentos.length > 2)
) {
  throw new Error(
    'Uso: node tools/testes/executar-compatibilidade.mjs firefox|safari|chrome PORTA_DRIVER PASTA_ATUAL [PASTA_ANTERIOR [PASTA_RETORNO]] ou PORTA_DRIVER --homologado OWNER/REPO CD_ATUAL CD_ANTERIOR PASTA_RETORNO',
  );
}
const driver = 'http://127.0.0.1:' + porta;

async function carregarCandidato(pasta) {
  const raiz = resolve(pasta);
  await validarPwaCandidato(raiz);
  const manifesto = JSON.parse(await readFile(resolve(raiz, 'ngsw.json'), 'utf8'));
  const identidade = JSON.parse(await readFile(resolve(raiz, 'metadados-build.json'), 'utf8'));
  return { pasta: raiz, manifesto, identidade };
}

let atual, anterior, retorno;
if (homologado) {
  const [repositorio, idAtual, idAnterior, pastaRetorno] = argumentos;
  retorno = await carregarCandidato(pastaRetorno);
  await comHomologacoes(repositorio, idAtual, idAnterior, async (par) => {
    console.log(par.triagem);
    atual = await carregarCandidato(par.pastaAtual);
    anterior = await carregarCandidato(par.pastaAnterior);
    assert.deepEqual(atual.identidade, par.atual.metadados);
    assert.deepEqual(anterior.identidade, par.anterior.metadados);
    validarRetornoHomologado(atual, anterior, retorno, par.atual.recibo.commit);
    console.log('Ensaio isolado dos CDs ' + idAtual + ' e ' + idAnterior + '.');
    console.log(
      'Builds originais: ' + atual.identidade.commit + ' / ' + anterior.identidade.commit,
    );
    console.log('Retorno LOCAL: ' + retorno.identidade.commit);
  });
} else {
  const [pastaAnterior, pastaRetorno] = argumentos;
  atual = await carregarCandidato(modoOuPasta);
  anterior = pastaAnterior ? await carregarCandidato(pastaAnterior) : null;
  retorno = pastaRetorno ? await carregarCandidato(pastaRetorno) : null;
  if (retorno) validarRetornoRollback(atual, anterior, retorno);
  if (anterior) console.log(triarRollbackGit(atual.identidade.commit, anterior.identidade.commit));
}

const candidatoInicial = anterior ?? atual;
const servidor = await iniciarServidorTesteAutenticado({ pastaDist: candidatoInicial.pasta });
if (homologado) {
  servidor.carregarConta('conta-a@cash.invalid', criarDadosDemonstracao());
}

async function chamar(metodo, caminho, corpo) {
  const resposta = await fetch(driver + caminho, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: AbortSignal.timeout(120_000),
  });
  const { value } = await resposta.json();
  if (!resposta.ok || value?.error) {
    throw new Error(
      'WebDriver: ' + metodo + ' ' + caminho + ': ' + (value?.message ?? resposta.status),
    );
  }
  return value;
}

let sessao;
const comando = (metodo, caminho, corpo) =>
  chamar(metodo, '/session/' + encodeURIComponent(sessao) + caminho, corpo);
const avaliar = (script, ...args) => comando('POST', '/execute/sync', { script, args });
const avaliarAsync = (script, ...args) => comando('POST', '/execute/async', { script, args });

async function esperar(script, descricao, ...args) {
  const fim = Date.now() + 90_000;
  while (Date.now() < fim) {
    if (await avaliar(script, ...args)) return;
    await aguardar(250);
  }
  throw new Error(descricao);
}

async function clicar(seletor) {
  await esperar(
    'return !!document.querySelector(arguments[0]);',
    'Controle ausente: ' + seletor,
    seletor,
  );
  await avaliar('document.querySelector(arguments[0]).click();', seletor);
}

async function recarregarPagina() {
  const inicio = await avaliar('return performance.timeOrigin;');
  await avaliar('setTimeout(() => location.reload(), 0);');
  await esperar(
    'return performance.timeOrigin !== arguments[0] && document.readyState === "complete";',
    'Navegador não concluiu a recarga normal.',
    inicio,
  );
}

async function navegar(rotulo, seletor) {
  await clicar('nav a[aria-label="' + rotulo + '"]');
  await esperar(
    'return !!document.querySelector(arguments[0]);',
    'Rota indisponível: ' + rotulo,
    seletor,
  );
}

async function preencher(seletor, valor) {
  await esperar(
    'return !!document.querySelector(arguments[0]);',
    'Campo indisponível: ' + seletor,
    seletor,
  );
  await avaliar(
    `const campo = document.querySelector(arguments[0]);
    campo.value = arguments[1]; campo.dispatchEvent(new Event('input', { bubbles: true }));
    campo.dispatchEvent(new Event('change', { bubbles: true }));`,
    seletor,
    valor,
  );
}

async function autenticar() {
  await esperar(
    'return location.pathname === "/entrar" && !!document.querySelector("#acesso-email");',
    'Tela de entrada indisponível.',
  );
  await preencher('#acesso-email', 'conta-a@cash.invalid');
  await preencher('#acesso-senha', SENHA_CONTA_TESTE);
  await clicar('button[type="submit"]');
  await esperar(
    'return location.pathname === "/dashboard" && !!document.querySelector("app-dashboard-page");',
    'Login autenticado não abriu o Dashboard.',
  );
}

async function conferirMeta(valor) {
  await navegar('Planejamento', '#editar-planejamento');
  await esperar(
    'return document.querySelector("app-planejamento-page .cash-resumo-linha strong")?.innerText.includes(arguments[0] + "%");',
    'Meta não persistiu: ' + valor,
    String(valor),
  );
}

async function gravarMeta(valor) {
  await navegar('Planejamento', '#editar-planejamento');
  await avaliar('document.querySelector("#editar-planejamento[aria-expanded=false]")?.click();');
  await preencher('#metaEconomiaPorcentagem', String(valor));
  await esperar(
    'return document.querySelector(".cash-gravacao")?.dataset.estado === "salvo" && document.querySelector("app-planejamento-page .cash-resumo-linha strong")?.innerText.includes(arguments[0] + "%");',
    'Gravação não confirmada: ' + valor,
    String(valor),
  );
}

async function conferirCache(build) {
  await esperar(
    'return !!navigator.serviceWorker?.controller;',
    'Service Worker não controla a página.',
  );
  const recursos = [
    ...new Set(
      build.manifesto.assetGroups
        .filter((g) => g.installMode === 'prefetch')
        .flatMap((g) => g.urls),
    ),
  ];
  assert.equal(
    recursos.some((u) => /\.wasm$/i.test(u)),
    false,
    'WASM legado encontrado no prefetch.',
  );
  const fim = Date.now() + 90_000;
  let faltantes;
  do {
    faltantes = await avaliarAsync(
      `const urls = arguments[0]; const done = arguments[arguments.length - 1];
      Promise.all(urls.map(async u => (await caches.match(new URL(u, location.origin).href)) ? null : u))
        .then(r => done(r.filter(Boolean)), e => done({ erro: String(e) }));`,
      recursos,
    );
    assert.ok(Array.isArray(faltantes), 'Erro consultando cache: ' + JSON.stringify(faltantes));
    if (faltantes.length === 0) return;
    await aguardar(250);
  } while (Date.now() < fim);
  assert.deepEqual(faltantes, [], 'Cache de prefetch incompleto.');
}

async function conferirIdentidade(build) {
  if (!build.identidade.commit) return;
  await navegar('Configurações', '#sobre');
  await clicar('.cash-configuracoes-abas a[href$="#sobre"]');
  await esperar(
    'return document.querySelector("#sobre [data-build-commit]")?.getAttribute("data-build-commit") === arguments[0];',
    'A versão em execução não corresponde ao candidato: ' + build.identidade.commit,
    build.identidade.commit,
  );
  if (retorno && (build === atual || build === retorno)) {
    await esperar(
      'return document.querySelector("#sobre [data-build-compilado-em]")?.getAttribute("data-build-compilado-em") === arguments[0];',
      'Data de compilação renderizada diverge: ' + build.identidade.compiladoEm,
      build.identidade.compiladoEm,
    );
  }
  const identidadeServida = await avaliarAsync(`const done = arguments[arguments.length - 1];
    fetch('/metadados-build.json').then(r => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(done, e => done({ erro: String(e) }));`);
  assert.deepEqual(identidadeServida, build.identidade, 'Metadados da versão servida divergentes.');
}

async function trocarCandidato(build, valor) {
  servidor.estado.raiz = build.pasta;
  await avaliar(
    'navigator.serviceWorker.controller.postMessage({ action: "CHECK_FOR_UPDATES", nonce: Date.now() % 1000000000 });',
  );
  await esperar(
    'return document.body.innerText.includes("Nova versão disponível");',
    'Versão não anunciada: ' + build.identidade.commit,
  );
  await recarregarPagina();
  await conferirIdentidade(build);
  await conferirMeta(valor);
  await conferirCache(build);
}

async function conferirMovimentacoes(movimentacoes) {
  await navegar('Transações', 'app-transacoes-page');
  for (const [descricao, valor] of movimentacoes) {
    await esperar(
      'return [...document.querySelectorAll(".cash-transacao-linha")].some(linha => linha.querySelector("p")?.textContent.trim() === arguments[0] && linha.querySelector(".cash-transacao-valor")?.textContent.includes(arguments[1]));',
      'Movimentação fictícia ausente ou com valor divergente: ' + descricao,
      descricao,
      valor,
    );
  }
}

async function gravarMovimentacao(descricao, centavos, valor) {
  await navegar('Transações', 'app-transacoes-page');
  await clicar('#abrir-transacao');
  await preencher('#descricao-transacao', descricao);
  await preencher('#formulario-transacao app-input-moeda input', centavos);
  await clicar('#formulario-transacao button[type=submit]');
  await esperar(
    'return !document.querySelector("#formulario-transacao");',
    'Gravação de movimentação não confirmada: ' + descricao,
  );
  await conferirMovimentacoes([[descricao, valor]]);
}

async function testarOffline(build) {
  await conferirCache(build);
  servidor.estado.offline = true;
  try {
    await recarregarPagina();
    await esperar(
      'return location.pathname === "/entrar" && document.body.innerText.includes("Serviço temporariamente indisponível");',
      'Casca PWA offline não comunicou indisponibilidade do servidor.',
    );
  } finally {
    servidor.estado.offline = false;
  }
  await recarregarPagina();
  await esperar(
    'return location.pathname === "/dashboard" && !!document.querySelector("app-dashboard-page");',
    'Sessão não foi restaurada após restabelecimento da conexão.',
  );
}

const registrosFicticios = [
  ['Mercado exemplo', '285,70'],
  ['Transporte exemplo', '85,00'],
  ['Cinema exemplo', '62,00'],
  ['Farmácia exemplo', '48,90'],
  ['Renda extra exemplo', '350,00'],
];

try {
  const origem = servidor.origem;
  const capacidades = { browserName: navegador, acceptInsecureCerts: false };
  if (navegador === 'firefox') capacidades['moz:firefoxOptions'] = { args: ['-headless'] };
  if (navegador === 'chrome')
    capacidades['goog:chromeOptions'] = { args: ['--headless', '--no-first-run'] };
  const criada = await chamar('POST', '/session', { capabilities: { alwaysMatch: capacidades } });
  sessao = criada.sessionId;
  assert.ok(sessao, 'WebDriver não devolveu sessão.');
  assert.equal(
    criada.capabilities.browserName.toLowerCase(),
    navegador,
    'Motor de navegador inesperado.',
  );
  console.log(
    'Navegador real: ' + criada.capabilities.browserName + ' ' + criada.capabilities.browserVersion,
  );
  await comando('POST', '/timeouts', { script: 60_000, pageLoad: 90_000 });
  await comando('POST', '/url', { url: origem + '/planejamento' });
  await autenticar();
  await conferirIdentidade(candidatoInicial);
  await gravarMeta(37);

  const workerAtivo = await avaliarAsync(`const done = arguments[arguments.length - 1];
    if (!navigator.serviceWorker) return done(false);
    navigator.serviceWorker.ready.then(registro => done(registro.active?.state === 'activated'), () => done(false));`);
  assert.ok(workerAtivo, 'Service Worker não ativou antes da primeira recarga.');
  await recarregarPagina();
  await conferirMeta(37);
  await conferirCache(candidatoInicial);

  const preservadas = homologado ? registrosFicticios : [];
  if (homologado) {
    await conferirMovimentacoes(preservadas);
  }
  const novas = [];
  if (anterior) {
    const primeiroGasto = ['Gasto fictício antes da atualização', '12,34'];
    const segundoGasto = ['Gasto fictício após a atualização', '56,78'];
    await gravarMovimentacao(primeiroGasto[0], '1234', primeiroGasto[1]);
    await trocarCandidato(atual, 37);
    novas.push(primeiroGasto);
    await conferirMovimentacoes([...preservadas, ...novas]);
    await gravarMeta(42);
    await gravarMovimentacao(segundoGasto[0], '5678', segundoGasto[1]);
    novas.push(segundoGasto);
    await trocarCandidato(anterior, 42);
    await testarOffline(anterior);
    console.log(
      'REVERSAO_ANTERIOR_OK: atualização, escrita remota e degradação offline no candidato anterior.',
    );
    await trocarCandidato(retorno ?? atual, 42);
    await testarOffline(retorno ?? atual);
    console.log('ROLLBACK_LOCAL_OK: retorno ao código atual com identidade e dados preservados.');
  } else {
    await testarOffline(atual);
  }

  console.log(
    'COMPATIBILIDADE_OK: autenticação, gravação remota, reload, cache PWA e degradação offline.',
  );
  console.log('Ainda requer teste manual de instalação no dispositivo.');
} finally {
  if (sessao)
    await comando('DELETE', '').catch((erro) =>
      console.error('Falha ao encerrar WebDriver:', erro.message),
    );
  servidor.fechar();
}
