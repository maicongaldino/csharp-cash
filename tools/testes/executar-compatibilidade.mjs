import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, extname } from 'node:path';
import { setTimeout as aguardar } from 'node:timers/promises';
import { createCipheriv, randomBytes, pbkdf2Sync } from 'node:crypto';
import { HEADERS_SEGURANCA } from '../publicacao/headers-seguranca.mjs';
import { validarPwaCandidato } from '../publicacao/validar-pwa-candidato.mjs';
import { triarRollbackGit } from '../publicacao/validar-rollback.mjs';
import { criarBancoDemonstracao } from './dados-demonstracao.mjs';
import { validarRetornoRollback, validarRetornoHomologado } from './retorno-rollback.mjs';
import { comHomologacoes } from '../publicacao/triar-rollback-homologado.mjs';

// Apenas WebDriver local (geckodriver, safaridriver ou chromedriver). Nunca aponta para produção.
const [navegador, porta, modoOuPasta = 'dist/csharp-cash', ...argumentos] = process.argv.slice(2);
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
const rotas = new Set([
  '/',
  '/dashboard',
  '/fixos',
  '/carteira',
  '/transacoes',
  '/planejamento',
  '/configuracoes',
]);
const tipos = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

async function carregarCandidato(pasta) {
  const raiz = resolve(pasta);
  await validarPwaCandidato(raiz);
  const manifesto = JSON.parse(await readFile(resolve(raiz, 'ngsw.json'), 'utf8'));
  const identidade = JSON.parse(await readFile(resolve(raiz, 'metadados-build.json'), 'utf8'));
  // Servir somente recursos do manifesto validado e os dois arquivos do SW.
  const recursos = new Map();
  for (const url of new Set([
    ...Object.keys(manifesto.hashTable),
    '/ngsw.json',
    '/ngsw-worker.js',
  ])) {
    const nome = decodeURIComponent(url.slice(1));
    recursos.set('/' + nome, await readFile(resolve(raiz, nome)));
  }
  return { manifesto, identidade, recursos };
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
let candidato = anterior ?? atual;
let offline = false;
const servidor = createServer((req, res) => {
  if (offline) {
    res.destroy();
    return;
  }
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }
    const nome = rotas.has(url) ? '/index.html' : url;
    const bytes = candidato.recursos.get(nome);
    if (!bytes) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      ...HEADERS_SEGURANCA,
      'Cache-Control': 'no-cache',
      'Content-Type': tipos[extname(nome)] ?? 'application/octet-stream',
    });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch {
    res.writeHead(400).end();
  }
});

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

async function botao(rotulo) {
  const localizar =
    'return [...document.querySelectorAll("main button")].some(b => b.textContent.trim() === arguments[0] && !b.disabled && b.getClientRects().length);';
  await esperar(localizar, 'Botão indisponível: ' + rotulo, rotulo);
  await avaliar(
    'Array.from(document.querySelectorAll("main button")).find(b => b.textContent.trim() === arguments[0] && !b.disabled && b.getClientRects().length).click();',
    rotulo,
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

async function conferirMeta(valor) {
  await navegar('Planejamento', '#metaEconomiaPorcentagem');
  await esperar(
    'return document.querySelector("#metaEconomiaPorcentagem")?.value === arguments[0] && document.querySelector("app-planejamento-page .cash-resumo-linha strong")?.innerText.includes(arguments[0] + "%");',
    'Meta não persistiu: ' + valor,
    String(valor),
  );
}

async function gravarMeta(valor) {
  await navegar('Planejamento', '#metaEconomiaPorcentagem');
  await avaliar('document.querySelector("#editar-planejamento[aria-expanded=false]")?.click();');
  await preencher('#metaEconomiaPorcentagem', String(valor));
  await esperar(
    'return document.querySelector(".cash-gravacao")?.dataset.estado === "salvo" && document.querySelector("app-planejamento-page .cash-resumo-linha strong")?.innerText.includes(arguments[0] + "%");',
    'Gravação não confirmada: ' + valor,
    String(valor),
  );
}

async function conferirCache(build) {
  try {
    await esperar(
      'return !!navigator.serviceWorker?.controller;',
      'Service Worker não controla a página.',
    );
  } catch (erro) {
    const estado = await avaliarAsync(`const done = arguments[arguments.length - 1];
      if (!navigator.serviceWorker) return done({ contextoSeguro: isSecureContext, api: false });
      navigator.serviceWorker.getRegistration().then(registro => done({
        contextoSeguro: isSecureContext,
        api: true,
        instalando: registro?.installing?.state,
        aguardando: registro?.waiting?.state,
        ativo: registro?.active?.state,
        escopo: registro?.scope,
      }), falha => done({ erro: falha.message }));`);
    throw new Error(erro.message + ' Diagnóstico: ' + JSON.stringify(estado), { cause: erro });
  }
  const recursos = [
    ...new Set(
      build.manifesto.assetGroups
        .filter((g) => g.installMode === 'prefetch')
        .flatMap((g) => g.urls),
    ),
  ];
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
  // No ciclo com três builds, também confirmar a identidade incorporada ao JS renderizado.
  if (retorno && (build === atual || build === retorno)) {
    await esperar(
      'return document.querySelector("#sobre [data-build-compilado-em]")?.getAttribute("data-build-compilado-em") === arguments[0];',
      'Data de compilação renderizada diverge: ' + build.identidade.compiladoEm,
      build.identidade.compiladoEm,
    );
  }
  // Com o SW controlando, esta leitura distingue duas compilações do mesmo SHA.
  const identidadeServida = await avaliarAsync(`const done = arguments[arguments.length - 1];
    fetch('/metadados-build.json').then(r => {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(done, e => done({ erro: String(e) }));`);
  assert.deepEqual(identidadeServida, build.identidade, 'Metadados da versão servida divergentes.');
}

async function trocarCandidato(build, valor) {
  candidato = build;
  // O mesmo protocolo de atualização do smoke Chromium; não apagar cache ou OPFS.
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

async function conferirExclusividade(origem) {
  const primeira = await comando('GET', '/window');
  const segunda = await comando('POST', '/window/new', { type: 'tab' });
  assert.ok(segunda.handle && segunda.handle !== primeira, 'Segunda aba não criada.');
  await comando('POST', '/window', { handle: segunda.handle });
  try {
    await comando('POST', '/url', { url: origem + '/planejamento' });
    await esperar(
      'return document.body.innerText.includes("outra aba");',
      'A segunda aba não foi bloqueada pelo Web Lock.',
    );
  } finally {
    await comando('DELETE', '/window');
    await comando('POST', '/window', { handle: primeira });
  }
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

async function testarOffline(build, valor, movimentacoes = []) {
  await conferirCache(build);
  offline = true;
  try {
    await recarregarPagina();
    await conferirIdentidade(build);
    await conferirMeta(valor);
    await conferirMovimentacoes(movimentacoes);
    await conferirMeta(valor);
  } finally {
    offline = false;
  }
}

const registrosFicticios = [
  ['Mercado exemplo', '285,70'],
  ['Transporte exemplo', '85,00'],
  ['Cinema exemplo', '62,00'],
  ['Farmácia exemplo', '48,90'],
  ['Renda extra exemplo', '350,00'],
];

async function restaurarBancoFicticio(temporario, metaAnterior) {
  // Importar um backup cifrado fictício produzido por implementação independente (Node).
  const senha = 'senha ficticia compatibilidade';
  const db = await criarBancoDemonstracao(temporario);
  const salt = randomBytes(16);
  const nonce = randomBytes(12);
  const cabecalho = Buffer.concat([Buffer.from('CASHBKP1'), salt, nonce]);
  const chave = pbkdf2Sync(senha, salt, 600_000, 32, 'sha256');
  const cifra = createCipheriv('aes-256-gcm', chave, nonce);
  cifra.setAAD(cabecalho);
  const cifrado = Buffer.concat([
    cabecalho,
    cifra.update(await readFile(db)),
    cifra.final(),
    cifra.getAuthTag(),
  ]);
  chave.fill(0);
  const arquivo = resolve(temporario, 'compatibilidade-ficticia.cashbackup');
  await writeFile(arquivo, cifrado, { flag: 'wx', mode: 0o600 });

  await navegar('Configurações', '#restaurar-dados');
  await clicar('.cash-configuracoes-abas a[href$="#restaurar-dados"]');
  const elemento = await comando('POST', '/element', {
    using: 'css selector',
    value: '#arquivo-restauracao',
  });
  const id = elemento['element-6066-11e4-a52e-4f735466cecf'];
  assert.ok(id, 'Input de arquivo não encontrado pelo WebDriver.');
  await comando('POST', '/element/' + encodeURIComponent(id) + '/value', { text: arquivo });
  await preencher('#senha-restauracao', 'senha ficticia incorreta');
  await avaliar(
    'const campo = document.querySelector("#restaurar-dados input[type=checkbox]"); if (!campo.checked) campo.click();',
  );
  await botao('Restaurar backup');
  await esperar(
    'return document.body.innerText.includes("Senha incorreta ou backup danificado");',
    'Senha incorreta não rejeitada.',
  );
  await conferirMeta(metaAnterior);
  await navegar('Configurações', '#restaurar-dados');
  await clicar('.cash-configuracoes-abas a[href$="#restaurar-dados"]');
  const campoAposFalha = await comando('POST', '/element', {
    using: 'css selector',
    value: '#arquivo-restauracao',
  });
  await comando(
    'POST',
    '/element/' +
      encodeURIComponent(campoAposFalha['element-6066-11e4-a52e-4f735466cecf']) +
      '/value',
    { text: arquivo },
  );
  await preencher('#senha-restauracao', senha);
  await avaliar(
    'const campo = document.querySelector("#restaurar-dados input[type=checkbox]"); if (!campo.checked) campo.click();',
  );
  await botao('Restaurar backup');
  await esperar(
    'return document.body.innerText.includes("Banco restaurado. Cópia de segurança:");',
    'Restauração não confirmada.',
  );
  await conferirMeta(20);
  await conferirMovimentacoes(registrosFicticios);
}

const temporario = await mkdtemp(resolve(tmpdir(), 'cash-compatibilidade-'));
try {
  await new Promise((resolver, rejeitar) => {
    servidor.once('error', rejeitar);
    servidor.listen(0, '127.0.0.1', resolver);
  });
  const origem = 'http://127.0.0.1:' + servidor.address().port;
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
  await esperar(
    'return !!document.querySelector("#metaEconomiaPorcentagem");',
    'SQLite/OPFS ou aplicação indisponível.',
  );
  await conferirIdentidade(candidato);
  await gravarMeta(37);
  const workerAtivo = await avaliarAsync(`const done = arguments[arguments.length - 1];
    if (!navigator.serviceWorker) return done(false);
    navigator.serviceWorker.ready.then(registro => done(registro.active?.state === 'activated'), () => done(false));`);
  assert.ok(workerAtivo, 'Service Worker não ativou antes da primeira recarga.');
  await recarregarPagina();
  await conferirMeta(37);
  await conferirCache(candidato);
  const preservadas = homologado ? registrosFicticios : [];
  if (homologado) {
    // Restaurar antes da primeira troca, não apenas depois do ciclo.
    await restaurarBancoFicticio(temporario, 37);
    await gravarMeta(37);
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
    await testarOffline(anterior, 42, [...preservadas, ...novas]);
    if (homologado) await conferirExclusividade(origem);
    console.log(
      'REVERSAO_ANTERIOR_OK: atualização, escrita e reabertura offline no candidato anterior.',
    );
    // Sem terceiro build, preservar o ensaio original, inclusive sua falha conhecida.
    // Com terceiro build, testar estratégia operacional de avanço por novo manifesto do mesmo SHA.
    await trocarCandidato(retorno ?? atual, 42);
    await testarOffline(retorno ?? atual, 42, [...preservadas, ...novas]);
    console.log('ROLLBACK_LOCAL_OK: retorno ao código atual com identidade e dados preservados.');
  } else {
    await testarOffline(atual, 37);
  }

  await conferirExclusividade(origem);
  await conferirMeta(anterior ? 42 : 37);
  if (!homologado) await restaurarBancoFicticio(temporario, anterior ? 42 : 37);
  await navegar('Configurações', '#backup-dados');
  await clicar('.cash-configuracoes-abas a[href$="#backup-dados"]');
  // O arquivo restaurado acima conserva uma senha anterior à política de criação.
  const novaSenha = 'Senha fictícia compatibilidade 27!';
  await botao('Criar backup');
  await preencher('#senha-backup-manual', novaSenha);
  await botao('Continuar');
  await preencher('#confirmar-senha-backup-manual', novaSenha);
  await clicar('app-senha-backup input[type=checkbox]');
  await botao('Gerar backup criptografado');
  await esperar(
    'return document.querySelector("#backup-dados a[download]")?.download.endsWith(".cashbackup");',
    'Exportação cifrada não preparada.',
  );
  await botao('Concluir');
  if (!(await avaliar('return typeof window.showDirectoryPicker === "function";'))) {
    await esperar(
      'return document.querySelector("app-destino-backup")?.innerText.includes("backup manual");',
      'Alternativa manual não apresentada.',
    );
  }
  await testarOffline(
    candidato,
    homologado ? 42 : 20,
    homologado ? [...preservadas, ...novas] : [],
  );
  console.log(
    'COMPATIBILIDADE_OK: gravação, exclusividade, reload, cache, offline, restauração cifrada, senha inválida e preparação de exportação.',
  );
  console.log('Ainda requer teste manual de instalação e gravação/download real no dispositivo.');
} finally {
  if (sessao)
    await comando('DELETE', '').catch((erro) =>
      console.error('Falha ao encerrar WebDriver:', erro.message),
    );
  servidor.close();
  await rm(temporario, { recursive: true, force: true });
}
