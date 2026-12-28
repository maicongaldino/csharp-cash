import { expect, test } from '@playwright/test';

const ROTAS_SIMULADORES = ['objetivo', 'avista-ou-parcelado', 'orcamento'] as const;

test.describe('Simuladores públicos e documentos legais', () => {
  test('redireciona raiz não autenticada para /simuladores', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/simuladores$/);
    await expect(page.locator('h1').first()).toBeVisible();
  });

  test('renderiza Política de Privacidade e Termos de Serviço sem overflow em 320px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });

    for (const [rota, titulo] of [
      ['/privacidade', 'Política de Privacidade'],
      ['/termos', 'Termos de Serviço'],
    ] as const) {
      await page.goto(rota);
      await expect(page.locator('h1').first()).toContainText(titulo);
      const semOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      );
      expect(semOverflow, `Overflow horizontal em ${rota}`).toBe(true);
    }
  });

  for (const rota of ROTAS_SIMULADORES) {
    test(`valida paridade de controles, navegação por teclado, responsividade e isolamento de rede em /simuladores/${rota}`, async ({
      page,
    }, testInfo) => {
      const requisicoesBackend: string[] = [];
      page.on('request', (req) => {
        const caminho = new URL(req.url()).pathname;
        if (/^\/(api|auth|hub)\//.test(caminho)) {
          requisicoesBackend.push(caminho);
        }
      });

      const url = `/simuladores/${rota}`;
      await page.goto(url);
      await expect(page.locator('.sim-resumo-mobile')).toBeAttached();

      // Desktop 1280x800: alinhamento de altura entre controles e resultado nas abas
      if (testInfo.project.name === 'desktop-chromium') {
        await page.setViewportSize({ width: 1280, height: 800 });
        for (const indiceAba of [0, 1]) {
          const aba = page.locator('.sim-abas button').nth(indiceAba);
          await aba.click();
          await expect(aba).toHaveAttribute('aria-selected', 'true');
          const alturasIguais = await page.evaluate(() => {
            const controles = document.querySelector<HTMLElement>('.sim-controles');
            const resultado = document.querySelector<HTMLElement>('.sim-resultado');
            if (!controles || !resultado) return false;
            return Math.abs(controles.offsetHeight - resultado.offsetHeight) <= 1;
          });
          expect(alturasIguais, `Painéis desalinhados em ${rota} (aba ${indiceAba})`).toBe(true);
        }
      }

      // Mobile 320x800 com reload completo
      await page.setViewportSize({ width: 320, height: 800 });
      await page.reload();
      await expect(page).toHaveURL(new RegExp(`/simuladores/${rota}$`));
      await expect(page.locator('.sim-resumo-mobile')).toBeVisible();

      // Paridade slider vs input number (max)
      const paridadeOk = await page.evaluate(() =>
        [...document.querySelectorAll('.sim-par-controle')].every((par) => {
          const slider = par.querySelector<HTMLInputElement>('input[type="range"]');
          const campo = par.querySelector<HTMLInputElement>('input[type="number"]');
          return Boolean(slider && campo && slider.max === campo.max);
        }),
      );
      expect(paridadeOk).toBe(true);

      // Resumo fixo inferior não encobre o primeiro input
      const semSobreposicao = await page.evaluate(() => {
        const input = document.querySelector('.sim-controles input');
        const resumo = document.querySelector('.sim-resumo-mobile');
        if (!input || !resumo) return false;
        return input.getBoundingClientRect().bottom < resumo.getBoundingClientRect().top;
      });
      expect(semSobreposicao).toBe(true);

      // Enter no primeiro input avança foco para o próximo campo numérico
      const camposNumericos = page.locator('.sim-controles input:not([type="range"])');
      await camposNumericos.first().focus();
      await page.keyboard.press('Enter');
      await expect(camposNumericos.nth(1)).toBeFocused();

      // Preset chip específico do simulador de objetivo
      if (rota === 'objetivo') {
        await page.locator('.sim-preset-chip').last().click();
        await expect(page.locator('input#sim-obj-meta')).toBeFocused();
      }

      // Clique no resumo mobile salta foco para o painel de resultado e oculta barra flutuante
      await page.locator('.sim-resumo-mobile').click();
      await expect(page.locator('.sim-resultado')).toBeFocused();
      await expect(page.locator('.sim-resumo-mobile')).toHaveCSS('visibility', 'hidden');

      // Seta direita nas abas exibe a tabela sem alterar a URL
      await page.locator('[role="tab"]').first().focus();
      await page.keyboard.press('ArrowRight');
      await expect(page.locator('.sim-tabela')).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/simuladores/${rota}$`));

      // Sem overflow horizontal na página nem na tabela
      const semOverflow = await page.evaluate(() => {
        const envoltorio = document.querySelector('.sim-tabela-envoltorio');
        const tabelaOk = !envoltorio || envoltorio.scrollWidth <= envoltorio.clientWidth + 1;
        return (
          tabelaOk &&
          document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1
        );
      });
      expect(semOverflow).toBe(true);

      // Zero chamadas ao backend autenticado
      expect(requisicoesBackend).toEqual([]);
    });
  }
});
