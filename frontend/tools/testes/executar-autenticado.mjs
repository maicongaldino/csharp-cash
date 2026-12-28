import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as aguardar } from 'node:timers/promises';
import { criarAuditoriaAcessibilidade } from './auditar-acessibilidade.mjs';
import { avaliar, conectar as conectarCdp, esperar } from './cdp.mjs';
import { resolverNavegador } from './navegador.mjs';
import {
  COOKIE_SESSAO_TESTE,
  SENHA_CONTA_TESTE,
  iniciarServidorTesteAutenticado,
} from './servidor-api-teste.mjs';

const pastaDist = resolve('dist/csharp-cash');

async function listarArquivosRecursivo(pasta) {
  const encontrados = [];
  for (const entrada of await readdir(pasta, { withFileTypes: true })) {
    const caminho = join(pasta, entrada.name);
    if (entrada.isDirectory()) {
      encontrados.push(...(await listarArquivosRecursivo(caminho)));
    } else {
      encontrados.push(caminho);
    }
  }
  return encontrados;
}

async function verificarAusenciaDeResiduosSqlite() {
  const arquivos = await listarArquivosRecursivo(pastaDist);
  const residuos = arquivos.filter((item) => /\.wasm$|sqlite/i.test(item));
  assert.deepEqual(residuos, [], 'Artefatos SQLite/WASM encontrados em dist/csharp-cash');

  const lock = await readFile(resolve('package-lock.json'), 'utf8');
  assert.equal(
    lock.includes('@sqlite.org/sqlite-wasm'),
    false,
    'Dependência @sqlite.org/sqlite-wasm ainda consta em frontend/package-lock.json',
  );
  console.log('Ausência de resíduos SQLite/WASM confirmada em dist e package-lock.json.');
}

async function preencherInput(comando, seletor, valor) {
  await avaliar(
    comando,
    `(() => {
      const el = document.querySelector(${JSON.stringify(seletor)});
      if (!el) throw new Error('Campo ausente: ' + ${JSON.stringify(seletor)});
      el.focus();
      el.value = ${JSON.stringify(valor)};
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('blur', { bubbles: true }));
    })()`,
  );
}

async function conectarNavegador(wsUrl, sockets) {
  const ws = new WebSocket(wsUrl);
  sockets.push(ws);
  await new Promise((resolver, rejeitar) => {
    ws.addEventListener('open', resolver, { once: true });
    ws.addEventListener('error', () => rejeitar(new Error('Falha WS navegador')), { once: true });
  });
  let seq = 0;
  return (method, params = {}) =>
    new Promise((resolver, rejeitar) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        ws.removeEventListener('message', receber);
        rejeitar(new Error('Timeout CDP navegador: ' + method));
      }, 15_000);
      function receber(evento) {
        const resposta = JSON.parse(evento.data);
        if (resposta.id !== id) return;
        clearTimeout(timer);
        ws.removeEventListener('message', receber);
        if (resposta.error) rejeitar(new Error(JSON.stringify(resposta.error)));
        else resolver(resposta.result);
      }
      ws.addEventListener('message', receber);
      ws.send(JSON.stringify({ id, method, params }));
    });
}

async function abrirAbaIsolada(endpoint, browser, sockets, registrar, url) {
  const { browserContextId } = await browser('Target.createBrowserContext');
  const { targetId } = await browser('Target.createTarget', {
    url,
    browserContextId,
  });
  const alvos = await (await fetch(endpoint + '/json/list')).json();
  const alvo = alvos.find((item) => item.id === targetId);
  assert.ok(alvo, 'Alvo de página isolada não encontrado');
  const pagina = await conectarCdp(alvo, sockets, registrar);
  return { pagina, browserContextId };
}

await verificarAusenciaDeResiduosSqlite();

const perfil = await mkdtemp(resolve(tmpdir(), 'cash-auth-'));
const auditoria = await criarAuditoriaAcessibilidade();
const servidor = await iniciarServidorTesteAutenticado({ pastaDist });

let navegador;
const sockets = [];
const diagnosticos = [];
const registrar = (msg) => {
  diagnosticos.push(msg);
  if (diagnosticos.length > 80) diagnosticos.shift();
};

try {
  const origem = servidor.origem;
  const executavel = resolverNavegador();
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

  let porta;
  const limite = Date.now() + 90_000;
  while (!porta && Date.now() < limite) {
    try {
      porta = (await readFile(resolve(perfil, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
    } catch {}
    if (!porta) await aguardar(200);
  }
  assert.ok(porta, 'DevTools indisponível');
  const endpoint = 'http://127.0.0.1:' + porta;

  const versaoCdp = await (await fetch(endpoint + '/json/version')).json();
  const browser = await conectarNavegador(versaoCdp.webSocketDebuggerUrl, sockets);

  const { pagina: nav1 } = await abrirAbaIsolada(
    endpoint,
    browser,
    sockets,
    registrar,
    `${origem}/dashboard`,
  );
  const { pagina: nav2 } = await abrirAbaIsolada(
    endpoint,
    browser,
    sockets,
    registrar,
    `${origem}/dashboard`,
  );

  // 1. Semear resíduo legado em OPFS e localStorage antes de autenticar para provar que não é lido nem apagado.
  await esperar(nav1, "location.pathname === '/entrar'", 'Guard não redirecionou para /entrar');
  await esperar(
    nav2,
    "location.pathname === '/entrar'",
    'Navegador 2 não redirecionou para /entrar',
  );
  await avaliar(
    nav1,
    `(async () => {
      localStorage.setItem('cash-legado-sentinela', 'intacto');
      const raiz = await navigator.storage.getDirectory();
      const arq = await raiz.getFileHandle('legado-antigo.db', { create: true });
      const w = await arq.createWritable();
      await w.write('SQLITE-LEGADO-FICTICIO');
      await w.close();
    })()`,
  );

  // 2. Auditoria Axe na tela de entrada e recuperação de acesso.
  await auditoria.auditar(nav1, 'entrar-escuro');
  if (process.env.CASH_CAPTURAS_CONTA) {
    const { writeFile } = await import('node:fs/promises');
    const foto = await nav1('Page.captureScreenshot', { captureBeyondViewport: true });
    await writeFile(join(tmpdir(), 'cash-entrar.png'), Buffer.from(foto.data, 'base64'));
  }
  await avaliar(nav1, 'document.querySelector(\'a[href="/recuperar-acesso"]\').click()');
  await esperar(
    nav1,
    "location.pathname === '/recuperar-acesso'",
    'Rota /recuperar-acesso não abriu',
  );
  await auditoria.auditar(nav1, 'recuperar-acesso-escuro');
  await avaliar(nav1, 'document.querySelector(\'a[href="/entrar"]\').click()');
  await esperar(nav1, "location.pathname === '/entrar'", 'Retorno para /entrar falhou');

  for (const cadastro of [true, false]) {
    const rota = cadastro ? '/entrar/criar-conta' : '/recuperar-acesso';
    const clicar = (seletor) => avaliar(nav1, `document.querySelector('${seletor}').click()`);
    const enviar = () => clicar('button[type="submit"]');
    const aguardarCampo = (id) =>
      esperar(nav1, `!!document.querySelector('#${id}')`, id + ' ausente');
    await clicar('a[href="' + rota + '"]');
    await esperar(
      nav1,
      `location.pathname==='${rota}' && document.activeElement.tagName==='H1'`,
      'Foco ausente',
    );
    const pressionarTab = async () => {
      for (const type of ['keyDown', 'keyUp']) {
        await nav1('Input.dispatchKeyEvent', {
          type,
          key: 'Tab',
          code: 'Tab',
          windowsVirtualKeyCode: 9,
        });
      }
    };
    if (cadastro) {
      await esperar(
        nav1,
        "!!document.querySelector('[data-entrar-google]')",
        'Botão Google não renderizou antes da navegação por Tab',
      );
    }
    await pressionarTab();
    if (cadastro) {
      await esperar(
        nav1,
        "document.activeElement.hasAttribute('data-entrar-google')",
        'Tab não chegou ao botão Google',
      );
      await pressionarTab();
      await esperar(
        nav1,
        "document.activeElement.id==='acesso-nome'",
        'Tab não chegou ao campo nome',
      );
      await pressionarTab();
    }
    await esperar(nav1, "document.activeElement.id==='acesso-email'", 'Tab não chegou ao e-mail');
    await preencherInput(nav1, '#acesso-email', 'nova@cash.invalid');
    if (!cadastro) {
      await enviar();
      await aguardarCampo('acesso-codigo');
    }
    await aguardarCampo('acesso-confirmacao');
    await auditoria.auditar(nav1, cadastro ? 'cadastro-escuro' : 'redefinir-escuro');
    await clicar('button[aria-controls="acesso-senha"]');
    await esperar(
      nav1,
      "document.querySelector('#acesso-senha').type==='text'",
      'Senha não revelada',
    );
    await clicar('button[aria-controls="acesso-senha"]');
    await esperar(
      nav1,
      "document.querySelector('#acesso-senha').type==='password'",
      'Senha não ocultada',
    );
    await nav1('Emulation.setDeviceMetricsOverride', {
      width: 320,
      height: 800,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await avaliar(nav1, "document.querySelector('.cash-acesso-tema').click()");
    await esperar(nav1, "document.documentElement.dataset.tema==='claro'", 'Tema claro não ativou');
    await aguardar(350);
    assert.ok(await avaliar(nav1, 'document.documentElement.scrollWidth<=innerWidth'));
    await auditoria.auditar(nav1, cadastro ? 'cadastro-claro' : 'redefinir-claro');
    if (process.env.CASH_CAPTURAS_CONTA) {
      const { writeFile } = await import('node:fs/promises');
      const foto = await nav1('Page.captureScreenshot', { captureBeyondViewport: true });
      await writeFile(
        join(tmpdir(), cadastro ? 'cash-cadastro.png' : 'cash-redefinir.png'),
        Buffer.from(foto.data, 'base64'),
      );
    }
    await nav1('Emulation.clearDeviceMetricsOverride');
    await avaliar(nav1, "document.querySelector('.cash-acesso-tema').click()");
    await esperar(
      nav1,
      "document.documentElement.dataset.tema==='escuro'",
      'Tema escuro não restaurou',
    );
    await preencherInput(nav1, '#acesso-senha', 'curta');
    await esperar(
      nav1,
      "document.querySelector('#requisitos')?.textContent?.includes('5 / 15 caracteres')",
      'Contador de senha em tempo real não atualizou',
    );
    await preencherInput(nav1, '#acesso-senha', 'senha fictícia de teste');
    await preencherInput(nav1, '#acesso-confirmacao', 'senha fictícia de teste');
    await esperar(
      nav1,
      "document.querySelector('#requisitos')?.textContent?.includes('23 caracteres') && document.querySelector('#requisitos')?.textContent?.includes('As senhas coincidem')",
      'Requisitos de senha e confirmação em tempo real não atualizaram',
    );
    if (cadastro) {
      await enviar();
      await aguardarCampo('acesso-codigo');
    }
    await preencherInput(nav1, '#acesso-codigo', '01234567');
    await enviar();
    await esperar(
      nav1,
      `document.querySelector('h1').textContent.includes('${cadastro ? 'Conta confirmada' : 'Senha redefinida'}')`,
      'Conclusão ausente',
    );
    await clicar('a[href="/entrar"]');
    await aguardarCampo('acesso-senha');
  }
  // 3. Erro distinto para credenciais inválidas (401) e indisponibilidade (503).
  await preencherInput(nav1, '#acesso-email', 'conta-a@cash.invalid');
  await preencherInput(nav1, '#acesso-senha', 'errada');
  await avaliar(nav1, 'document.querySelector(\'button[type="submit"]\').click()');
  await esperar(
    nav1,
    "document.querySelector('[data-erro-acesso]')?.textContent?.includes('inválidos')",
    'Mensagem de credenciais inválidas ausente',
  );

  servidor.estado.indisponivel = true;
  await preencherInput(nav1, '#acesso-senha', SENHA_CONTA_TESTE);
  await avaliar(nav1, 'document.querySelector(\'button[type="submit"]\').click()');
  await esperar(
    nav1,
    "document.querySelector('[data-erro-acesso]')?.textContent?.includes('indisponível')",
    'Mensagem de servidor indisponível ausente',
  );
  servidor.estado.indisponivel = false;

  // 4. Login na Conta A (vazia) nos dois navegadores isolados.
  for (const nav of [nav1, nav2]) {
    await preencherInput(nav, '#acesso-email', 'conta-a@cash.invalid');
    await preencherInput(nav, '#acesso-senha', SENHA_CONTA_TESTE);
    await avaliar(nav, 'document.querySelector(\'button[type="submit"]\').click()');
    await esperar(nav, "location.pathname === '/dashboard'", 'Dashboard autenticado não abriu');
    await esperar(
      nav,
      "document.querySelector('[data-sincronizacao]')?.textContent?.includes('Tempo real ativo')",
      'SignalR não conectou no navegador',
    );
  }

  // 4b. Raiz / autenticada deve direcionar diretamente para /dashboard.
  await nav1('Page.navigate', { url: `${origem}/` });
  await esperar(
    nav1,
    "location.pathname === '/dashboard' && !!document.querySelector('nav a')",
    'Raiz / autenticada não direcionou para /dashboard',
  );

  // 5. Conferir ausência de cookie HttpOnly e de JWT/dados financeiros em storage.
  const segurancaNavegador = await avaliar(
    nav1,
    `(() => ({
      cookie: document.cookie,
      local: Object.entries(localStorage),
      session: Object.entries(sessionStorage),
    }))()`,
  );
  assert.equal(
    segurancaNavegador.cookie.includes(COOKIE_SESSAO_TESTE),
    false,
    'Cookie HttpOnly exposto ao JS',
  );
  assert.equal(
    JSON.stringify(segurancaNavegador.local).includes('eyJ'),
    false,
    'JWT encontrado em localStorage',
  );
  assert.equal(segurancaNavegador.session.length, 0, 'sessionStorage não deveria guardar dados');

  // 6. Convergência automática entre dois navegadores (Cartão).
  await avaliar(nav2, 'document.querySelector(\'nav a[href="/carteira"]\').click()');
  await esperar(nav2, "location.pathname === '/carteira'", 'Nav 2 não abriu Carteira');
  await avaliar(nav1, 'document.querySelector(\'nav a[href="/carteira"]\').click()');
  await esperar(nav1, "location.pathname === '/carteira'", 'Nav 1 não abriu Carteira');

  await avaliar(
    nav1,
    `Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Adicionar cartão')).click()`,
  );
  await esperar(nav1, "!!document.querySelector('#nome-cartao')", 'Formulário de cartão não abriu');
  await preencherInput(nav1, '#nome-cartao', 'Cartão Tempo Real');
  await preencherInput(nav1, '#limite-cartao', '250000');
  const inicioConvergencia = Date.now();
  await avaliar(
    nav1,
    'document.querySelector(\'#formulario-cartao button[type="submit"]\').click()',
  );
  await esperar(
    nav2,
    "document.body.innerText.includes('Cartão Tempo Real')",
    'Navegador 2 não convergiu automaticamente após cadastro do cartão',
  );
  const latenciaCartaoMs = Date.now() - inicioConvergencia;
  console.log(`Convergência em tempo real (dois navegadores): ${latenciaCartaoMs} ms`);
  assert.ok(latenciaCartaoMs < 5000, 'Latência de convergência excedeu limite do ensaio');

  // 7. Modo offline no Navegador 2 deve exibir aviso claro sem apagar estado carregado.
  await nav2('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
  await avaliar(nav2, "window.dispatchEvent(new Event('offline'))");
  await esperar(
    nav2,
    "document.querySelector('[data-aviso-offline]')?.textContent?.includes('Sem conexão')",
    'Aviso offline ausente no modo autenticado',
  );
  assert.equal(
    await avaliar(nav2, "document.body.innerText.includes('Cartão Tempo Real')"),
    true,
    'Dados em memória sumiram ao ficar offline',
  );
  await nav2('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await avaliar(nav2, "window.dispatchEvent(new Event('online'))");
  await esperar(
    nav2,
    "!document.querySelector('[data-aviso-offline]')",
    'Aviso offline não desapareceu ao voltar online',
  );

  // 8. Auditoria Axe em Dashboard e Configurações autenticadas (sem abas Backup/Restaurar legadas).
  await avaliar(nav1, 'document.querySelector(\'nav a[href="/dashboard"]\').click()');
  await esperar(nav1, "location.pathname === '/dashboard'", 'Retorno ao Dashboard falhou');
  await auditoria.auditar(nav1, 'dashboard-autenticado-escuro');
  const indicadores = "document.querySelectorAll('[data-indicador]').length";
  const quantidade = await avaliar(nav1, indicadores);
  assert.ok(quantidade > 0);
  await avaliar(nav1, "document.querySelector('.cash-privacidade').click()");
  await esperar(
    nav1,
    "document.querySelector('.cash-privacidade').ariaPressed==='true' && Array.from(document.querySelectorAll('app-valor-privado [aria-hidden=true]')).some(e=>e.innerText==='R$ •••••' && e.nextElementSibling?.textContent==='Valor oculto' && e.nextElementSibling.offsetWidth<=1)",
    'Máscara ausente',
  );
  for (const tema of ['escuro', 'claro']) {
    if (tema === 'claro')
      await avaliar(nav1, "document.querySelector('.cash-tema-alternar').click()");
    await esperar(nav1, "document.documentElement.dataset.tema==='" + tema + "'", 'Tema incorreto');
    for (const width of [1280, 320]) {
      await nav1('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await aguardar(350);
      assert.equal(await avaliar(nav1, indicadores), quantidade);
      assert.doesNotMatch(
        await avaliar(
          nav1,
          "[document.body.innerText,...Array.from(document.querySelectorAll('[aria-label],[title],input'),e=>[e.ariaLabel,e.title,e.value].join(' '))].join(' ')",
        ),
        /R\$\s*\d/,
      );
      const arvore = await nav1('Accessibility.getFullAXTree');
      const textos = arvore.nodes
        .filter((n) => !n.ignored)
        .map((n) => n.name?.value ?? '')
        .join(' ');
      assert.match(textos, /Valor oculto/);
      assert.doesNotMatch(textos, /R\$\s*(?:•|\d)/);
      const nome = 'privacidade-' + tema + '-' + width;
      if (process.env.CASH_CAPTURAS_CONTA) {
        const { writeFile } = await import('node:fs/promises');
        const foto = await nav1('Page.captureScreenshot', { captureBeyondViewport: true });
        await writeFile(join(tmpdir(), nome + '.png'), Buffer.from(foto.data, 'base64'));
      }
      await auditoria.auditar(nav1, nome);
      await avaliar(nav1, "document.querySelector('.cash-perfil-abrir').click()");
      await aguardar(300);
      await auditoria.auditar(nav1, 'perfil-' + nome);
      if (process.env.CASH_CAPTURAS_CONTA) {
        const { writeFile } = await import('node:fs/promises');
        const foto = await nav1('Page.captureScreenshot');
        await writeFile(
          join(tmpdir(), 'perfil-' + nome + '.png'),
          Buffer.from(foto.data, 'base64'),
        );
      }
      await avaliar(nav1, "document.querySelector('#cash-perfil').hidePopover()");
    }
  }
  for (const rota of ['carteira', 'transacoes', 'fixos', 'planejamento', 'dashboard']) {
    await avaliar(nav1, `document.querySelector('nav a[href="/${rota}"]').click()`);
    await esperar(
      nav1,
      `!!document.querySelector('app-${rota}-page h1')`,
      'Página ausente ' + rota,
    );
    await aguardar(250);
    assert.doesNotMatch(await avaliar(nav1, 'document.body.innerText'), /R\$\s*\d/);
    if (rota === 'carteira')
      assert.ok(
        await avaliar(nav1, "document.querySelector('.cash-cartao-premium')?.checkVisibility()"),
      );
  }
  await nav1('Emulation.clearDeviceMetricsOverride');
  await avaliar(
    nav1,
    "document.querySelector('.cash-tema-alternar').click();document.querySelector('.cash-privacidade').click()",
  );

  await avaliar(nav1, 'document.querySelector(\'nav a[href="/configuracoes"]\').click()');
  await esperar(nav1, "location.pathname === '/configuracoes'", 'Configurações não abriu');
  const abasConfig = await avaliar(
    nav1,
    "Array.from(document.querySelectorAll('.cash-configuracoes-abas a')).map(a => a.textContent.trim())",
  );
  assert.deepEqual(abasConfig, ['Conta', 'Aparência', 'Notificações', 'Sobre']);
  await auditoria.auditar(nav1, 'configuracoes-autenticado-escuro');

  // 9. Logout e troca para Conta B devem isolar completamente o estado em memória.
  await avaliar(
    nav1,
    `Array.from(document.querySelectorAll('app-configuracoes-page button')).find(b => b.textContent.includes('Sair deste dispositivo')).click()`,
  );
  await esperar(nav1, "location.pathname === '/entrar'", 'Logout não retornou para /entrar');

  await preencherInput(nav1, '#acesso-email', 'conta-b@cash.invalid');
  await preencherInput(nav1, '#acesso-senha', SENHA_CONTA_TESTE);
  await avaliar(nav1, 'document.querySelector(\'button[type="submit"]\').click()');
  await esperar(nav1, "location.pathname === '/dashboard'", 'Login da Conta B falhou');
  await avaliar(nav1, 'document.querySelector(\'nav a[href="/carteira"]\').click()');
  await esperar(nav1, "location.pathname === '/carteira'", 'Carteira da Conta B não abriu');
  assert.equal(
    await avaliar(nav1, "document.body.innerText.includes('Cartão Tempo Real')"),
    false,
    'Dados da Conta A vazaram para a Conta B',
  );

  // 10. Confirmar que resíduos legados (localStorage e OPFS) permaneceram intactos sem leitura/exclusão.
  const legadoIntacto = await avaliar(
    nav1,
    `(async () => {
      const raiz = await navigator.storage.getDirectory();
      const arq = await raiz.getFileHandle('legado-antigo.db');
      const texto = await (await arq.getFile()).text();
      return localStorage.getItem('cash-legado-sentinela') === 'intacto' && texto === 'SQLITE-LEGADO-FICTICIO';
    })()`,
  );
  assert.equal(legadoIntacto, true, 'Resíduo legado foi alterado ou apagado');

  // 11. Fluxo de perfil (nome/apelido) e exclusão definitiva de conta (Conta B) com código no e-mail e auditoria Axe.
  await avaliar(nav1, 'document.querySelector(\'nav a[href="/configuracoes"]\').click()');
  await esperar(
    nav1,
    "location.pathname === '/configuracoes'",
    'Configurações da Conta B não abriu',
  );
  await preencherInput(nav1, '#perfil-nome', 'Maria Teste');
  await avaliar(
    nav1,
    `Array.from(document.querySelectorAll('app-configuracoes-page button')).find(b => b.textContent.includes('Salvar nome')).click()`,
  );
  await esperar(
    nav1,
    "document.querySelector('.cash-perfil-abrir')?.getAttribute('aria-label') === 'Conta de Maria Teste'",
    'Nome do perfil não atualizou no cabeçalho',
  );
  await aguardar(250);
  await auditoria.auditar(nav1, 'configuracoes-perfil');
  await avaliar(
    nav1,
    `Array.from(document.querySelectorAll('app-configuracoes-page button')).find(b => b.textContent.includes('Excluir minha conta')).click()`,
  );
  await esperar(
    nav1,
    "!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').textContent.includes('irreversível')",
    'Diálogo de exclusão de conta não abriu',
  );
  await aguardar(350);
  await auditoria.auditar(nav1, 'excluir-conta-etapa-aviso');
  await avaliar(
    nav1,
    `Array.from(document.querySelectorAll('dialog[open] button')).find(b => b.textContent.includes('Enviar código por e-mail')).click()`,
  );
  await esperar(
    nav1,
    "!!document.querySelector('#excluir-conta-codigo')",
    'Campo de código de exclusão não apareceu',
  );
  await aguardar(350);
  await auditoria.auditar(nav1, 'excluir-conta-etapa-codigo');

  // Código errado deve exibir erro sem encerrar a sessão.
  await preencherInput(nav1, '#excluir-conta-codigo', '000000');
  await avaliar(
    nav1,
    `Array.from(document.querySelectorAll('dialog[open] button')).find(b => b.textContent.includes('Excluir conta definitivamente')).click()`,
  );
  await esperar(
    nav1,
    '!!document.querySelector(\'dialog[open] [role="alert"]\')',
    'Erro de código inválido não foi exibido',
  );

  // Código válido conclui exclusão e redireciona para /entrar?contaExcluida=1.
  await preencherInput(nav1, '#excluir-conta-codigo', '12345678');
  await avaliar(
    nav1,
    `Array.from(document.querySelectorAll('dialog[open] button')).find(b => b.textContent.includes('Excluir conta definitivamente')).click()`,
  );
  await esperar(
    nav1,
    "location.pathname === '/entrar' && location.search.includes('contaExcluida=1') && !!document.querySelector('[data-conta-excluida]')",
    'Redirecionamento pós-exclusão para /entrar?contaExcluida=1 falhou',
  );
  await aguardar(350);
  await auditoria.auditar(nav1, 'entrar-conta-excluida');

  auditoria.finalizar();
  console.log('Ensaio E2E autenticado concluído com sucesso.');
} catch (erro) {
  console.error('Diagnóstico Chrome autenticado:\n' + diagnosticos.join('\n'));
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
