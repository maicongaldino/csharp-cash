import AxeBuilder from '@axe-core/playwright';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  COOKIE_SESSAO_TESTE,
  SENHA_CONTA_TESTE,
  iniciarServidorTesteAutenticado,
} from '../tools/testes/servidor-api-teste.mjs';

interface ServidorAutenticado {
  origem: string;
  estado: { offline: boolean; indisponivel: boolean };
  fechar: () => void;
}

async function listarArquivosRecursivo(pasta: string): Promise<string[]> {
  const itens = await readdir(pasta, { withFileTypes: true });
  const resultado: string[] = [];
  for (const item of itens) {
    const caminho = join(pasta, item.name);
    if (item.isDirectory()) {
      resultado.push(...(await listarArquivosRecursivo(caminho)));
    } else {
      resultado.push(caminho);
    }
  }
  return resultado;
}

async function auditarAxe(page: Page, contexto: string): Promise<void> {
  const relatorio = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const graves = relatorio.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious',
  );
  expect(graves, `Axe (${contexto}): ${JSON.stringify(graves, null, 2)}`).toEqual([]);
}

async function entrar(page: Page, email: string, senha = SENHA_CONTA_TESTE): Promise<void> {
  await expect(page).toHaveURL(/\/entrar/);
  await page.locator('#acesso-email').fill(email);
  await page.locator('#acesso-senha').fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.locator('app-dashboard-page')).toBeVisible();
}

test.describe('Autenticação BFF, sincronização em tempo real, privacidade e isolamento', () => {
  test.describe.configure({ mode: 'serial' });

  let servidor: ServidorAutenticado;

  test.beforeAll(async () => {
    const pastaDist = resolve('dist/csharp-cash');
    servidor = (await iniciarServidorTesteAutenticado({
      pastaDist,
      porta: 0,
      cookieHttpLocal: true,
    })) as ServidorAutenticado;
  });

  test.afterAll(() => {
    servidor?.fechar();
  });

  test('garante ausência de resíduos SQLite/WASM na build e no lockfile', async () => {
    const arquivos = await listarArquivosRecursivo(resolve('dist/csharp-cash'));
    const residuos = arquivos.filter((a) => /\.wasm$|sqlite/i.test(a));
    expect(residuos).toEqual([]);

    const lockfile = await readFile(resolve('package-lock.json'), 'utf8');
    expect(lockfile).not.toContain('@sqlite.org/sqlite-wasm');
  });

  test('fluxos de cadastro, recuperação de senha, requisitos em tempo real, tema e acessibilidade', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop-chromium',
      'Jornada completa de formulário em desktop',
    );

    await page.goto(`${servidor.origem}/dashboard`);
    await expect(page).toHaveURL(/\/entrar/);
    await auditarAxe(page, 'entrar-escuro');

    for (const rota of ['/entrar/criar-conta', '/recuperar-acesso'] as const) {
      await page.locator(`a[href="${rota}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${rota}$`));
      await expect(page.locator('h1').first()).toBeFocused();

      if (rota === '/entrar/criar-conta') {
        await expect(page.locator('[data-entrar-google]')).toBeVisible();
        await page.keyboard.press('Tab');
        await expect(page.locator('[data-entrar-google]')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator('#acesso-nome')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.locator('#acesso-email')).toBeFocused();
      } else {
        await page.keyboard.press('Tab');
        await expect(page.locator('#acesso-email')).toBeFocused();
      }

      await page.locator('#acesso-email').fill('nova@cash.invalid');
      if (rota === '/recuperar-acesso') {
        await page.locator('button[type="submit"]').click();
        await expect(page.locator('#acesso-codigo')).toBeVisible();
      }
      await expect(page.locator('#acesso-confirmacao')).toBeVisible();
      await auditarAxe(page, `${rota}-escuro`);

      // Alternar visibilidade da senha
      const alternarSenha = page.locator('button[aria-controls="acesso-senha"]');
      await alternarSenha.click();
      await expect(page.locator('#acesso-senha')).toHaveAttribute('type', 'text');
      await alternarSenha.click();
      await expect(page.locator('#acesso-senha')).toHaveAttribute('type', 'password');

      // Tema claro em 320px sem overflow + Axe
      await page.setViewportSize({ width: 320, height: 800 });
      await page.locator('.cash-acesso-tema').click();
      await expect(page.locator('html')).toHaveAttribute('data-tema', 'claro');
      const semOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(semOverflow).toBe(true);
      await auditarAxe(page, `${rota}-claro-320`);

      await page.setViewportSize({ width: 1280, height: 800 });
      await page.locator('.cash-acesso-tema').click();
      await expect(page.locator('html')).toHaveAttribute('data-tema', 'escuro');

      // Feedback de senha em tempo real
      await page.locator('#acesso-senha').fill('curta');
      await expect(page.locator('#requisitos')).toContainText('5 / 15 caracteres');
      await page.locator('#acesso-senha').fill('senha fictícia de teste');
      await page.locator('#acesso-confirmacao').fill('senha fictícia de teste');
      await expect(page.locator('#requisitos')).toContainText('23 caracteres');
      await expect(page.locator('#requisitos')).toContainText('As senhas coincidem');

      if (rota === '/entrar/criar-conta') {
        await page.locator('button[type="submit"]').click();
        await expect(page.locator('#acesso-codigo')).toBeVisible();
      }
      await page.locator('#acesso-codigo').fill('01234567');
      await page.locator('button[type="submit"]').click();
      await expect(page.locator('h1').first()).toContainText(
        rota === '/entrar/criar-conta' ? 'Conta confirmada' : 'Senha redefinida',
      );
      await page.locator('a[href="/entrar"]').click();
      await expect(page.locator('#acesso-senha')).toBeVisible();
    }

    // Erros distintos: 401 vs 503
    await page.locator('#acesso-email').fill('conta-a@cash.invalid');
    await page.locator('#acesso-senha').fill('errada');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.locator('[data-erro-acesso]')).toContainText('inválidos');

    servidor.estado.indisponivel = true;
    await page.locator('#acesso-senha').fill(SENHA_CONTA_TESTE);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page.locator('[data-erro-acesso]')).toContainText('indisponível');
    servidor.estado.indisponivel = false;
  });

  test('sincronização SignalR em dois contextos, resiliência offline, privacidade, isolamento e exclusão de conta', async ({
    browser,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Multi-contexto SignalR em desktop');

    const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const nav1 = await ctx1.newPage();
    const nav2 = await ctx2.newPage();

    try {
      await nav1.goto(`${servidor.origem}/dashboard`);
      await nav2.goto(`${servidor.origem}/dashboard`);
      await expect(nav1).toHaveURL(/\/entrar/);
      await expect(nav2).toHaveURL(/\/entrar/);

      // Semear armazenamento legado para garantir que nunca é apagado
      await nav1.evaluate(() => {
        localStorage.setItem('cash-legado-sentinela', 'intacto');
      });

      await entrar(nav1, 'conta-a@cash.invalid');
      await entrar(nav2, 'conta-a@cash.invalid');
      await expect(nav1.locator('[data-sincronizacao]')).toContainText('Tempo real ativo');
      await expect(nav2.locator('[data-sincronizacao]')).toContainText('Tempo real ativo');

      // Segurança de cookies HttpOnly e storages
      const seguranca = await nav1.evaluate(
        (cookieSessao) => ({
          temCookieSessao: document.cookie.includes(cookieSessao),
          temJwtNoLocal: JSON.stringify(Object.entries(localStorage)).includes('eyJ'),
          totalSessionStorage: sessionStorage.length,
        }),
        COOKIE_SESSAO_TESTE,
      );
      expect(seguranca).toEqual({
        temCookieSessao: false,
        temJwtNoLocal: false,
        totalSessionStorage: 0,
      });

      // Convergência SignalR entre dois contextos (Cartão)
      await nav1.locator('nav a[href="/carteira"]').click();
      await nav2.locator('nav a[href="/carteira"]').click();
      await expect(nav1).toHaveURL(/\/carteira/);
      await expect(nav2).toHaveURL(/\/carteira/);

      await nav1.getByRole('button', { name: /Adicionar cartão/i }).click();
      await nav1.locator('#nome-cartao').fill('Cartão Tempo Real');
      await nav1.locator('#limite-cartao').fill('250000');
      await nav1.locator('#formulario-cartao button[type="submit"]').click();

      await expect(nav2.locator('body')).toContainText('Cartão Tempo Real', { timeout: 5_000 });

      // Resiliência offline / online no contexto 2
      await ctx2.setOffline(true);
      await nav2.evaluate(() => window.dispatchEvent(new Event('offline')));
      await expect(nav2.locator('[data-aviso-offline]')).toContainText('Sem conexão');
      await expect(nav2.locator('body')).toContainText('Cartão Tempo Real');
      await ctx2.setOffline(false);
      await nav2.evaluate(() => window.dispatchEvent(new Event('online')));
      await expect(nav2.locator('[data-aviso-offline]')).toBeHidden();

      // Modo privacidade no Dashboard + mascaramento visual + sem vazamento de valores
      await nav1.locator('nav a[href="/dashboard"]').click();
      await expect(nav1.locator('app-dashboard-page')).toBeVisible();
      await auditarAxe(nav1, 'dashboard-autenticado-escuro');

      await nav1.locator('.cash-perfil-abrir').click();
      await nav1
        .locator('#cash-perfil')
        .getByRole('button', { name: 'Ocultar valores financeiros' })
        .click();
      await nav1.locator('#cash-perfil').evaluate((el) => (el as HTMLElement).hidePopover());

      await expect(nav1.locator('.cash-shell')).toHaveAttribute('data-privacidade', 'true');
      const vazaValor = await nav1.evaluate(() => /R\$\s*\d/.test(document.body.innerText));
      expect(vazaValor).toBe(false);

      // Abas de Configurações (sem abas legadas de Backup/Restaurar)
      await nav1.locator('nav a[href="/configuracoes"]').click();
      await expect(nav1).toHaveURL(/\/configuracoes/);
      const abas = await nav1.locator('.cash-configuracoes-abas a').allInnerTexts();
      expect(abas.map((t) => t.trim())).toEqual(['Conta', 'Aparência', 'Notificações', 'Sobre']);
      await auditarAxe(nav1, 'configuracoes-autenticado-escuro');

      // Logout e isolamento entre Conta A e Conta B
      await nav1
        .locator('app-configuracoes-page')
        .getByRole('button', { name: /Sair deste dispositivo/i })
        .click();
      await expect(nav1).toHaveURL(/\/entrar/);

      await entrar(nav1, 'conta-b@cash.invalid');
      await nav1.locator('nav a[href="/carteira"]').click();
      await expect(nav1.locator('app-carteira-page')).toBeVisible();
      await expect(nav1.locator('body')).not.toContainText('Cartão Tempo Real');

      // Legado preservado
      const legado = await nav1.evaluate(() => localStorage.getItem('cash-legado-sentinela'));
      expect(legado).toBe('intacto');

      // Edição de nome do perfil + exclusão definitiva da Conta B
      await nav1.locator('nav a[href="/configuracoes"]').click();
      await nav1.locator('#perfil-nome').fill('Maria Teste');
      await nav1
        .locator('app-configuracoes-page')
        .getByRole('button', { name: /Salvar nome/i })
        .click();
      await expect(nav1.locator('.cash-perfil-abrir')).toHaveAttribute(
        'aria-label',
        'Conta de Maria Teste',
      );
      await auditarAxe(nav1, 'configuracoes-perfil');

      await nav1
        .locator('app-configuracoes-page')
        .getByRole('button', { name: /Excluir minha conta/i })
        .click();
      const dialogoExclusao = nav1.locator('dialog[open]');
      await expect(dialogoExclusao).toContainText('irreversível');
      await auditarAxe(nav1, 'excluir-conta-aviso');

      await dialogoExclusao.getByRole('button', { name: /Enviar código por e-mail/i }).click();
      await expect(dialogoExclusao.locator('#excluir-conta-codigo')).toBeVisible();
      await auditarAxe(nav1, 'excluir-conta-codigo');

      // Código inválido mantém autenticado e mostra alerta
      await dialogoExclusao.locator('#excluir-conta-codigo').fill('000000');
      await dialogoExclusao.getByRole('button', { name: /Excluir conta definitivamente/i }).click();
      await expect(dialogoExclusao.locator('[role="alert"]')).toBeVisible();

      // Código válido conclui exclusão
      await dialogoExclusao.locator('#excluir-conta-codigo').fill('12345678');
      await dialogoExclusao.getByRole('button', { name: /Excluir conta definitivamente/i }).click();
      await expect(nav1).toHaveURL(/\/entrar\?contaExcluida=1/);
      await expect(nav1.locator('[data-conta-excluida]')).toBeVisible();
      await auditarAxe(nav1, 'entrar-conta-excluida');
    } finally {
      await ctx1.close();
      await ctx2.close();
    }
  });
});
