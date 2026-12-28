import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { autenticarSessao } from './helpers';

test.describe('Fluxos críticos e acessibilidade WCAG 2.2 AA', () => {
  test('atalho PWA (?acao=novo-gasto) abre lançamento rápido e registra despesa', async ({
    page,
  }) => {
    await autenticarSessao(page);

    await page.goto('/dashboard?acao=novo-gasto');
    const dialogo = page.getByRole('dialog', { name: 'Novo gasto rápido' });
    await expect(dialogo).toBeVisible();

    const descricaoUnica = `Café Playwright ${Date.now()}`;
    await dialogo.locator('#rapido-descricao').fill(descricaoUnica);
    await dialogo.locator('#rapido-valor').fill('18.50');
    await dialogo.getByRole('button', { name: 'Registrar gasto' }).click();

    await expect(dialogo).toBeHidden();
    await page.goto('/transacoes');
    await expect(page.locator('app-transacoes-page')).toContainText(descricaoUnica);
  });

  test('alterna tema claro/escuro e modo de privacidade no menu da conta', async ({ page }) => {
    await autenticarSessao(page);

    await page.locator('.cash-perfil-abrir').click();
    const menu = page.locator('#cash-perfil');
    await expect(menu).toBeVisible();

    const botaoTema = menu.getByRole('button', { name: 'Tema escuro' });
    const estadoInicial = await botaoTema.getAttribute('aria-pressed');
    await botaoTema.click();
    await expect(botaoTema).toHaveAttribute(
      'aria-pressed',
      estadoInicial === 'true' ? 'false' : 'true',
    );

    const botaoPrivacidade = menu.getByRole('button', { name: 'Ocultar valores financeiros' });
    await botaoPrivacidade.click();
    await expect(page.locator('.cash-shell')).toHaveAttribute('data-privacidade', 'true');
  });

  test('mantém zero violações críticas ou sérias de acessibilidade nas telas principais', async ({
    page,
  }) => {
    await page.goto('/entrar');
    await expect(page.locator('#acesso-email')).toBeVisible();
    const relatorioEntrada = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const gravesEntrada = relatorioEntrada.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(gravesEntrada, JSON.stringify(gravesEntrada, null, 2)).toEqual([]);

    await autenticarSessao(page);

    for (const rota of ['/dashboard', '/configuracoes']) {
      await page.goto(rota);
      await page.locator('main h1').first().waitFor({ state: 'visible' });
      const relatorio = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const graves = relatorio.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(graves, `${rota}: ${JSON.stringify(graves, null, 2)}`).toEqual([]);
    }
  });
});
