import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  SENHA_CONTA_TESTE,
  iniciarServidorTesteAutenticado,
} from '../tools/testes/servidor-api-teste.mjs';

interface ServidorJornadas {
  origem: string;
  estado: { offline: boolean; indisponivel: boolean };
  fechar: () => void;
}

async function entrar(page: Page, origem: string, email = 'conta-a@cash.invalid'): Promise<void> {
  await page.goto(`${origem}/entrar`);
  await page.locator('#acesso-email').fill(email);
  await page.locator('#acesso-senha').fill(SENHA_CONTA_TESTE);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.locator('app-dashboard-page')).toBeVisible();
}

async function navegarPorMenu(page: Page, titulo: string): Promise<void> {
  await page.locator(`nav.cash-nav a[title="${titulo}"]`).click();
}

async function verificarCsp(page: Page): Promise<void> {
  const resultado = await page.evaluate(async () => {
    delete document.documentElement.dataset['cashCspTeste'];
    const script = document.createElement('script');
    script.textContent = 'document.documentElement.dataset.cashCspTeste = "executado";';
    document.head.appendChild(script);
    script.remove();
    let dataUrlBloqueado = false;
    try {
      await fetch('data:text/plain,cash-csp-teste');
    } catch {
      dataUrlBloqueado = true;
    }
    return {
      scriptBloqueado: document.documentElement.dataset['cashCspTeste'] === undefined,
      dataUrlBloqueado,
    };
  });
  expect(resultado).toEqual({ scriptBloqueado: true, dataUrlBloqueado: true });
}

test.describe('Jornadas completas da aplicação (paridade total CDP → Playwright)', () => {
  test.describe.configure({ mode: 'serial' });

  let servidor: ServidorJornadas;

  test.beforeAll(async () => {
    servidor = (await iniciarServidorTesteAutenticado({
      pastaDist: resolve('dist/csharp-cash'),
      porta: 0,
      cookieHttpLocal: true,
    })) as ServidorJornadas;
  });

  test.afterAll(() => {
    servidor?.fechar();
  });

  test('CSP, Planejamento (auto-save, simulador isolado e acessibilidade), navegação responsiva e temas', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Jornada desktop/multi-viewport');

    await entrar(page, servidor.origem);
    await navegarPorMenu(page, 'Planejamento');
    await expect(page.locator('#editar-planejamento')).toBeVisible();

    await verificarCsp(page);

    // Modal de edição do planejamento e nomes acessíveis
    await expect(page.locator('#editar-planejamento')).toHaveAttribute('aria-expanded', 'false');
    await page.locator('#editar-planejamento').click();
    await expect(page.locator('#editar-planejamento')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#edicao-planejamento dialog[open]')).toBeVisible();
    for (const rotulo of ['Renda mensal', 'Total já guardado', 'Objetivo financeiro']) {
      await expect(page.getByRole('textbox', { name: rotulo })).toBeVisible();
    }
    await page.locator('#edicao-planejamento .cash-dialogo-fechar').click();
    await expect(page.locator('#edicao-planejamento dialog[open]')).toBeHidden();

    // Matriz de cabeçalho e navegação nas 8 larguras
    for (const largura of [320, 390, 768, 1024, 1280, 1440, 2560, 3440]) {
      await page.setViewportSize({ width: largura, height: 900 });
      const medidas = await page.evaluate(() => {
        const nav = document.querySelector<HTMLElement>('.cash-nav');
        const links = [...document.querySelectorAll<HTMLElement>('nav a')].filter((a) =>
          a.checkVisibility(),
        );
        const ativo =
          document.querySelector('nav a[aria-current="page"]')?.getAttribute('title') ?? '';
        return {
          largura: document.documentElement.clientWidth,
          documento: document.documentElement.scrollWidth,
          navBottom: nav ? nav.getBoundingClientRect().bottom : 0,
          innerHeight: window.innerHeight,
          links: links.map((a) => ({
            altura: a.getBoundingClientRect().height,
            esquerda: a.getBoundingClientRect().left,
            direita: a.getBoundingClientRect().right,
          })),
          ativo,
        };
      });
      expect(medidas.documento).toBeLessThanOrEqual(medidas.largura + 1);
      expect(medidas.links.length).toBe(largura < 768 ? 5 : 6);
      expect(medidas.ativo).toBe('Planejamento');
      expect(
        medidas.links.every(
          (l) => l.altura >= 44 && l.esquerda >= 0 && l.direita <= medidas.largura + 1,
        ),
      ).toBe(true);
      if (largura < 768) {
        expect(Math.abs(medidas.navBottom - medidas.innerHeight)).toBeLessThanOrEqual(1);
      }
    }

    // Navegação única, temas e preferências legadas ignoradas
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.locator('.cash-sidebar-controle')).toHaveCount(0);
    await navegarPorMenu(page, 'Configurações');
    await page.locator('a[href$="#aparencia"]').click();
    await expect(page.locator('#aparencia')).toBeVisible();
    await expect(page.locator('[name="navegacao-desktop"]')).toHaveCount(0);
    await page.locator('#aparencia label', { has: page.locator('#tema-claro') }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'claro');
    await page.locator('#aparencia label', { has: page.locator('#tema-escuro') }).click();
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'escuro');

    await page.evaluate(() => localStorage.setItem('csharp-cash-ui-navegacao-desktop', 'dock'));
    await page.reload();
    await expect(page.locator('.cash-shell')).not.toHaveAttribute('data-navegacao-desktop');

    // Auto-save do Planejamento com flush ao trocar de rota
    await navegarPorMenu(page, 'Planejamento');
    await page.locator('#editar-planejamento').click();
    const campoMeta = page.locator('#metaEconomiaPorcentagem');
    for (const valor of ['35', '36', '37']) {
      await campoMeta.fill(valor);
    }
    await page.locator('#edicao-planejamento .cash-dialogo-fechar').click();
    await navegarPorMenu(page, 'Carteira');
    await expect(page.locator('app-carteira-page')).toBeVisible();
    await navegarPorMenu(page, 'Planejamento');
    await expect(page.locator('#painel-objetivo [data-meta-economia]')).toContainText(
      '37% da renda',
    );

    const beforeUnloadLivre = await page.evaluate(() =>
      window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    );
    expect(beforeUnloadLivre).toBe(true);

    // Simulador interno de objetivo isolado da persistência
    await page.locator('#abrir-simulador').click();
    await expect(page.locator('#painel-simulador > dialog[open]')).toBeVisible();
    await page.locator('#personalizar-cenario').click();
    await expect(page.locator('app-simulador-objetivo #painel-visao-base')).toBeVisible();
    await page.locator('#renda-simulada').fill('500000');
    await page.locator('#alvo-simulado').fill('1000000');
    await page.locator('#saldo-simulado').fill('0');
    await page.getByRole('button', { name: 'Concluir personalização' }).click();
    await expect(page.locator('#personalizar-cenario')).toBeFocused();

    await page.locator('#percentual-exato').fill('101');
    await expect(page.locator('#percentual-exato')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('[data-simulador-prazo]')).toHaveCount(0);

    await page.locator('#percentual-exato').fill('20');
    await expect(page.locator('[data-simulador-prazo]')).toContainText('10 meses');

    await page.locator('#painel-simulador .cash-dialogo-fechar').click();
    await expect(page.locator('#abrir-simulador')).toBeFocused();
    await page.reload();
    await expect(page.locator('#painel-objetivo [data-meta-economia]')).toContainText(
      '37% da renda',
    );
  });

  test('Transações (seletores, validações, CRUD, erro 422, descarte e exclusão) + notificações', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Jornada completa de transações');

    await entrar(page, servidor.origem);
    await navegarPorMenu(page, 'Transações');
    await expect(page).toHaveURL(/\/transacoes$/);

    await page.locator('#abrir-transacao').click();
    await expect(page.locator('#formulario-transacao')).toBeVisible();

    // Seletor de pagamento + Escape restaurando foco
    const gatilhoPagamento = page.locator('app-pagamento-select .cash-seletor-gatilho');
    await gatilhoPagamento.click();
    await page.locator('dialog[open] button[data-valor="PIX"]').click();
    await expect(gatilhoPagamento).toContainText('Pix');

    await gatilhoPagamento.click();
    await page.keyboard.press('Escape');
    await expect(gatilhoPagamento).toBeFocused();

    await gatilhoPagamento.click();
    await page.locator('dialog[open] button[data-valor="DINHEIRO"]').click();

    // Seletor de data (ano/mês + Escape)
    const gatilhoData = page.locator('app-input-data button[aria-expanded]');
    await gatilhoData.click();
    await expect(page.locator('.cash-calendario-dias')).toBeVisible();
    await page.locator('button[aria-label$=", selecionar ano"]').click();
    await page.locator('.cash-calendario-opcoes button[aria-pressed="true"]').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.cash-calendario-dias')).toBeHidden();

    // Validação de campo obrigatório e valor acima do limite
    await page.locator('#formulario-transacao button[type="submit"]').click();
    await expect(page.locator('#formulario-transacao app-mensagem-erro').first()).toContainText(
      'Campo obrigatório',
    );

    await page.locator('#descricao-transacao').fill('Compra fictícia smoke');
    await page.locator('#formulario-transacao app-input-moeda input').fill('999999999999999999');
    await page.locator('#formulario-transacao button[type="submit"]').click();
    await expect(page.locator('#formulario-transacao')).toContainText(
      'Informe um valor monetário válido dentro do limite permitido',
    );

    // Criação válida + persistência após reload
    await page.locator('#formulario-transacao app-input-moeda input').fill('1234');
    await page.locator('#formulario-transacao button[type="submit"]').click();
    await expect(page.locator('#formulario-transacao')).toBeHidden();
    await expect(page.locator('app-transacoes-page')).toContainText('Compra fictícia smoke');

    // Erro 422 do servidor preserva rascunho + confirmação de descarte
    await page.locator('#abrir-transacao').click();
    await expect(page.locator('#descricao-transacao')).toHaveValue('');
    await page.locator('#descricao-transacao').fill('Compra excedente smoke');
    await page.locator('#formulario-transacao app-input-moeda input').fill('4503599627370400');
    await page.locator('#formulario-transacao button[type="submit"]').click();
    await expect(page.locator('body')).toContainText('Não foi possível salvar. Tente novamente.');
    await expect(page.locator('#descricao-transacao')).toHaveValue('Compra excedente smoke');

    await page.locator('#formulario-transacao').getByRole('button', { name: 'Descartar' }).click();
    await page
      .locator('app-dialogo-confirmacao dialog[open]')
      .getByRole('button', { name: /Descartar/i })
      .click();
    await expect(page.locator('#formulario-transacao')).toBeHidden();

    await page.reload();
    await expect(page.locator('app-transacoes-page')).toContainText('Compra fictícia smoke');
    await expect(page.locator('app-transacoes-page')).toContainText('12,34');

    // Menu de linha + exclusão cancelada com Escape preserva registro e foco
    const gatilhoMenu = page
      .locator('.cash-transacao-linha app-menu-acoes .cash-menu-gatilho')
      .first();
    await gatilhoMenu.click();
    await page.locator(':popover-open [data-acao="excluir"]').click();
    await expect(page.locator('app-dialogo-confirmacao dialog[open]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('app-dialogo-confirmacao dialog[open]')).toBeHidden();
    await expect(gatilhoMenu).toBeFocused();
    await expect(page.locator('app-transacoes-page')).toContainText('Compra fictícia smoke');

    // Notificações em memória (sem chaves legadas em localStorage) + clique fora do diálogo
    await navegarPorMenu(page, 'Planejamento');
    await page.locator('#editar-planejamento').click();
    await page.getByRole('textbox', { name: 'Objetivo financeiro' }).fill('10000');
    await expect(page.locator('.cash-gravacao[data-estado="salvo"]')).toBeVisible();
    await page.getByRole('textbox', { name: 'Total já guardado' }).fill('10000');
    await expect(page.locator('.cash-gravacao[data-estado="salvo"]')).toBeVisible();
    await page.locator('#edicao-planejamento .cash-dialogo-fechar').click();

    await page.locator('.cash-notificacoes-abrir').click();
    const central = page.locator('.cash-central[open]');
    await expect(central).toBeVisible();
    const artigoMeta = central.locator('article', { hasText: 'Você alcançou seu objetivo!' });
    await expect(artigoMeta).toContainText('Nova');
    const chavesLegadas = await page.evaluate(() => [
      localStorage.getItem('csharp-cash-notificacoes-v1'),
      localStorage.getItem('csharp-cash-notificacoes-v2'),
    ]);
    expect(chavesLegadas).toEqual([null, null]);
    await artigoMeta.getByRole('button', { name: 'Marcar como lida' }).click();
    await expect(artigoMeta).toContainText('Lida');
    await central.getByRole('button', { name: 'Fechar notificações' }).click();
  });

  test('Dashboard (7 gráficos analíticos, Ctrl+K, modal mobile, skip-link), Sobre/PWA, matriz 6×9 e offline', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Jornada analítica e matriz completa');

    await entrar(page, servidor.origem);

    // 7 visões analíticas do Dashboard
    await page.locator('[data-dashboard-modo="analise"]').click();
    await expect(page.locator('[data-dashboard-modo="analise"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const visoes: [string, string, string][] = [
      ['geral', 'evolucao', 'app-grafico-evolucao-financeira .apexcharts-svg'],
      ['geral', 'saldo', 'app-grafico-saldo-acumulado-apex .apexcharts-svg'],
      ['gastos', 'categorias', 'app-grafico-donut-apex'],
      ['gastos', 'frequencia', 'app-grafico-fluxo-diario-apex .apexcharts-svg'],
      ['gastos', 'composicao', '.cash-analise-composicao'],
      ['tendencias', 'comparacao', 'app-analise-comparativa'],
      ['tendencias', 'intensidade', 'app-mapa-despesas'],
    ];

    for (const [grupo, pagina, seletor] of visoes) {
      await page.locator(`[data-analise-grupo="${grupo}"]`).click();
      await page.locator(`[data-analise-pagina="${pagina}"]`).click();
      await expect(page.locator(seletor).first()).toBeVisible();
      await expect(page.locator('[data-analise-ativa]')).toHaveCount(1);
      await expect(page.locator('app-grafico-apex [role="alert"]')).toHaveCount(0);
    }

    await page.locator('[data-dashboard-modo="lista"]').click();

    // Busca global Ctrl+K sem acento
    await page.locator('.cash-marca-link').focus();
    await page.keyboard.press('Control+k');
    await expect(page.locator('#cash-busca-campo')).toBeFocused();
    await page.locator('#cash-busca-campo').fill('cartao');
    await expect(page.locator('#cash-busca [data-destino]')).toHaveCount(1);
    await expect(page.locator('#cash-busca [data-destino]')).toContainText('Carteira');
    await page.keyboard.press('Enter');
    await expect(page.locator('app-carteira-page')).toBeVisible();

    // Novo gasto mobile (390x640) + Escape restaurando foco + Skip link
    await navegarPorMenu(page, 'Dashboard');
    await page.setViewportSize({ width: 390, height: 640 });
    const botaoNovoGasto = page.getByRole('button', { name: 'Novo gasto', exact: true });
    await botaoNovoGasto.click();
    await expect(page.locator('app-novo-gasto-modal dialog[open]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('app-novo-gasto-modal dialog[open]')).toBeHidden();
    await expect(botaoNovoGasto).toBeFocused();

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.locator('.cash-pular').focus();
    await page.locator('.cash-pular').click();
    await expect(page.locator('#conteudo-principal')).toBeFocused();

    // Configurações > Sobre: versão + eventos simulados de instalação PWA
    await navegarPorMenu(page, 'Configurações');
    await page.locator('app-configuracoes-page .cash-configuracoes-abas a[href$="#sobre"]').click();
    await expect(page.locator('#sobre')).toBeVisible();
    await expect(page.locator('#sobre [data-versao]')).not.toBeEmpty();

    await page.evaluate(() => {
      const evento = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: 'dismissed' }>;
      };
      evento.prompt = async () => Promise.resolve();
      evento.userChoice = Promise.resolve({ outcome: 'dismissed' });
      window.dispatchEvent(evento);
    });
    const botaoInstalar = page.locator('#instalar-aplicativo').getByRole('button', {
      name: 'Instalar aplicativo',
    });
    await expect(botaoInstalar).toBeVisible();
    await botaoInstalar.click();
    await expect(page.locator('#instalar-aplicativo')).toContainText('Instalação cancelada');

    await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    await expect(page.locator('#instalar-aplicativo')).toContainText(
      'Aplicação instalada ou aberta em modo aplicativo',
    );

    // Matriz responsiva: 6 rotas × viewports representativos (320, 768, 844x390 landscape, 1440, 2560)
    const rotas: [string, string][] = [
      ['Dashboard', 'app-dashboard-page'],
      ['Fixos', 'app-fixos-page'],
      ['Transações', 'app-transacoes-page'],
      ['Carteira', 'app-carteira-page'],
      ['Planejamento', 'app-planejamento-page'],
      ['Configurações', 'app-configuracoes-page'],
    ];
    const viewports = [
      { width: 320, height: 900 },
      { width: 768, height: 900 },
      { width: 844, height: 390 },
      { width: 1440, height: 900 },
      { width: 2560, height: 900 },
    ];

    for (const [titulo, seletorPagina] of rotas) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await navegarPorMenu(page, titulo);
      await expect(page.locator(seletorPagina)).toBeVisible();
      for (const vp of viewports) {
        await page.setViewportSize(vp);
        const ok = await page.evaluate(() => {
          const h1 = document.querySelector('main h1');
          const marca = document.querySelector('app-header svg.cash-marca');
          const r = marca?.getBoundingClientRect();
          return (
            Boolean(h1 && h1.textContent && h1.textContent.trim().length > 0) &&
            Boolean(r && r.width >= 36 && r.height >= 36) &&
            document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
          );
        });
        expect(ok, `Layout inválido em ${titulo} (${vp.width}×${vp.height})`).toBe(true);
      }
    }

    // Degradação offline do servidor + CSP preservada
    await page.setViewportSize({ width: 1280, height: 800 });
    servidor.estado.offline = true;
    try {
      await page.reload();
      await expect(page).toHaveURL(/\/entrar/);
      await expect(page.locator('body')).toContainText('Serviço temporariamente indisponível');
      await verificarCsp(page);
    } finally {
      servidor.estado.offline = false;
    }
  });
});
