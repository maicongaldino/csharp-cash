import { expect, test } from '@playwright/test';
import { autenticarSessao } from './helpers';

interface IconeManifesto {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

interface AtalhoManifesto {
  name: string;
  url: string;
}

interface ManifestoPwa {
  short_name: string;
  display: string;
  icons: IconeManifesto[];
  shortcuts?: AtalhoManifesto[];
}

test.describe('PWA, instalação iOS/Android e navegação responsiva', () => {
  test('expõe manifesto PWA completo com ícones PNG, atalhos e meta tags iOS', async ({
    page,
    request,
  }) => {
    await page.goto('/entrar');

    await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute(
      'content',
      'yes',
    );
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
      'href',
      /apple-touch-icon-180\.png/,
    );

    const resposta = await request.get('/manifest.webmanifest');
    expect(resposta.ok()).toBe(true);
    const manifesto = (await resposta.json()) as ManifestoPwa;

    expect(manifesto.short_name).toBe('C#ASH');
    expect(manifesto.display).toBe('standalone');
    expect(
      manifesto.icons.some((icone) => icone.type === 'image/png' && icone.sizes === '192x192'),
    ).toBe(true);
    expect(
      manifesto.icons.some((icone) => icone.type === 'image/png' && icone.sizes === '512x512'),
    ).toBe(true);
    expect(manifesto.shortcuts?.some((atalho) => atalho.url === '/dashboard?acao=novo-gasto')).toBe(
      true,
    );
  });

  test('mantém sessão BFF sem tokens em storage e adapta a barra de navegação por dispositivo', async ({
    page,
  }, testInfo) => {
    await autenticarSessao(page);

    const tokensNoStorage = await page.evaluate(() => {
      const chaves = [...Object.keys(localStorage), ...Object.keys(sessionStorage)];
      return chaves.filter((chave) => /token|jwt|refresh|access/i.test(chave));
    });
    expect(tokensNoStorage).toEqual([]);

    const linksVisiveis = page.locator('.cash-nav a:visible');
    const ehMobile = testInfo.project.name.startsWith('mobile-');

    if (ehMobile) {
      await expect(linksVisiveis).toHaveCount(5);
      await expect(page.locator('.cash-nav a[data-apenas-desktop="true"]')).toBeHidden();

      const semOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(semOverflow).toBe(true);

      // Configurações acessível pelo avatar no topo (padrão app bancário)
      await page.locator('.cash-perfil-abrir').click();
      const menuPerfil = page.locator('#cash-perfil');
      await expect(menuPerfil).toBeVisible();
      await menuPerfil.getByRole('link', { name: /Configurações/i }).click();
      await expect(page).toHaveURL(/\/configuracoes/);
    } else {
      await expect(linksVisiveis).toHaveCount(6);
      await expect(page.locator('.cash-banner-pwa')).toBeHidden();
    }
  });

  test('exibe banner descartável e guia visual de instalação no Safari do iPhone', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-safari', 'Cenário específico do Safari iOS');

    await autenticarSessao(page);

    const banner = page.locator('.cash-banner-pwa');
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Como instalar' }).click();

    const dialogo = page.getByRole('dialog', { name: 'Instalar o C#ASH no celular' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo).toContainText('Toque em Compartilhar');
    await expect(dialogo).toContainText('Adicionar à Tela de Início');

    await dialogo.getByRole('button', { name: 'Entendi' }).click();
    await expect(dialogo).toBeHidden();

    await banner.getByRole('button', { name: 'Dispensar aviso de instalação' }).click();
    await expect(banner).toBeHidden();

    await page.reload();
    await expect(page.locator('app-dashboard-page')).toBeVisible();
    await expect(page.locator('.cash-banner-pwa')).toBeHidden();
  });
});
