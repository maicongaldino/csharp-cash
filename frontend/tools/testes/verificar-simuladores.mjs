import assert from 'node:assert/strict';
import { avaliar, esperar, recarregar } from './cdp.mjs';

export async function verificarSimuladores(comando, origem) {
  await comando('Emulation.setDeviceMetricsOverride', {
    width: 320,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  try {
    await comando('Page.navigate', { url: origem + '/' });
    await esperar(
      comando,
      "location.pathname === '/simuladores' && !!document.querySelector('h1')",
      'Raiz deslogada não redirecionou para /simuladores',
    );
    for (const legal of [
      { rota: '/privacidade', titulo: 'Política de Privacidade' },
      { rota: '/termos', titulo: 'Termos de Serviço' },
    ]) {
      await comando('Page.navigate', { url: origem + legal.rota });
      await esperar(
        comando,
        `location.pathname === ${JSON.stringify(legal.rota)} && document.querySelector('h1')?.textContent?.includes(${JSON.stringify(legal.titulo)})`,
        'Documento legal indisponível: ' + legal.rota,
      );
      assert.equal(
        await avaliar(
          comando,
          'document.documentElement.scrollWidth <= document.documentElement.clientWidth',
        ),
        true,
        'Overflow horizontal em ' + legal.rota,
      );
    }
    for (const rota of ['objetivo', 'avista-ou-parcelado', 'orcamento']) {
      const url = origem + '/simuladores/' + rota;
      const pronto =
        'location.href === ' +
        JSON.stringify(url) +
        " && !!document.querySelector('.sim-resumo-mobile')";
      await comando('Page.navigate', { url });
      await esperar(comando, pronto, 'Simulador indisponível: ' + rota);
      await comando('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 800,
        deviceScaleFactor: 1,
        mobile: false,
      });
      for (const aba of [0, 1]) {
        await avaliar(
          comando,
          "document.querySelectorAll('.sim-abas button')[" + aba + '].click()',
        );
        await esperar(
          comando,
          "document.querySelectorAll('.sim-abas button')[" +
            aba +
            "].getAttribute('aria-selected') === 'true'",
          'Falha na troca de visão',
        );
        assert.equal(
          await avaliar(
            comando,
            "document.querySelector('.sim-controles').offsetHeight === document.querySelector('.sim-resultado').offsetHeight",
          ),
          true,
          'Painéis desalinhados em ' + rota,
        );
      }
      await comando('Emulation.setDeviceMetricsOverride', {
        width: 320,
        height: 800,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await recarregar(comando);
      await esperar(comando, pronto, 'Falha ao recarregar: ' + rota);
      assert.equal(
        await avaliar(
          comando,
          `[...document.querySelectorAll('.sim-par-controle')].every(par => {
          const slider = par.querySelector('input[type=range]');
          const campo = par.querySelector('input[type=number]');
          return slider && campo && slider.max === campo.max;
        })`,
        ),
        true,
        'Limites divergentes nos controles de ' + rota,
      );
      assert.equal(
        await avaliar(
          comando,
          `document.querySelector('.sim-controles input').getBoundingClientRect().bottom <
        document.querySelector('.sim-resumo-mobile').getBoundingClientRect().top`,
        ),
        true,
        'Primeiro campo encoberto em ' + rota,
      );
      await avaliar(comando, "document.querySelector('.sim-controles input').focus()");
      await comando('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'Enter',
        windowsVirtualKeyCode: 13,
      });
      assert.equal(
        await avaliar(
          comando,
          "document.activeElement === document.querySelectorAll('.sim-controles input:not([type=range])')[1]",
        ),
        true,
        'Avanço pelo teclado em ' + rota,
      );
      if (rota === 'objetivo') {
        await avaliar(comando, "document.querySelector('.sim-preset-chip:last-child').click()");
        assert.equal(
          await avaliar(comando, "document.activeElement.matches('input#sim-obj-meta')"),
          true,
        );
      }
      await avaliar(comando, "document.querySelector('.sim-resumo-mobile').click()");
      assert.equal(
        await avaliar(comando, "document.activeElement.matches('.sim-resultado')"),
        true,
        rota,
      );
      await esperar(
        comando,
        "getComputedStyle(document.querySelector('.sim-resumo-mobile')).visibility === 'hidden'",
        'Resumo sobrepõe os detalhes em ' + rota,
      );
      await avaliar(comando, "document.querySelector('[role=tab]').focus()");
      await comando('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight' });
      await esperar(
        comando,
        "!!document.querySelector('.sim-tabela')",
        'Tabela inacessível: ' + rota,
      );
      assert.equal(await avaliar(comando, 'location.href'), url);
      assert.equal(
        await avaliar(
          comando,
          `(() => {
        const tabela = document.querySelector('.sim-tabela-envoltorio');
        return tabela.scrollWidth <= tabela.clientWidth;
      })()`,
        ),
        true,
        'Rolagem lateral no extrato de ' + rota,
      );
      assert.equal(
        await avaliar(
          comando,
          'document.documentElement.scrollWidth <= document.documentElement.clientWidth',
        ),
        true,
        rota,
      );
      assert.deepEqual(
        await avaliar(
          comando,
          `performance.getEntriesByType('resource').map(e=>new URL(e.name).pathname).filter(p=>/^\\/(api|auth|hub)\\//.test(p))`,
        ),
        [],
      );
    }
  } finally {
    await comando('Emulation.clearDeviceMetricsOverride');
  }
}
