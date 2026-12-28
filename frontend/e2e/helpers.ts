import { expect, type Page } from '@playwright/test';

export const EMAIL_DEMO = 'conta-a@cash.invalid';
export const SENHA_DEMO = 'SenhaSintetica#2026';

export async function autenticarSessao(page: Page): Promise<void> {
  await page.goto('/entrar');
  await page.locator('#acesso-email').fill(EMAIL_DEMO);
  await page.locator('#acesso-senha').fill(SENHA_DEMO);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.locator('app-dashboard-page')).toBeVisible();
}
