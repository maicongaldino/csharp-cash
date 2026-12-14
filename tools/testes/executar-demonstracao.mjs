import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as aguardar } from 'node:timers/promises';
import {
  avaliar,
  clicarFundoDialogo,
  esperar,
  aguardarLayoutEstavel,
  recarregar,
  selecionarAnalise,
} from './cdp.mjs';
import { preencherRascunho, rascunhoPreservado } from './rascunho-navegador.mjs';
import {
  capturasRelease,
  validarCapturaRelease,
  validarCapturasRelease,
} from '../publicacao/capturas-release.mjs';

/** Cenários de interface com base fictícia, acessibilidade e galeria da release. */
export async function executarDemonstracao({
  primeiro,
  navegar,
  base,
  gerarCapturas,
  pastaCapturasRelease,
  restaurarHistorico,
  auditoria,
  versaoEsperada,
  buildEsperado,
}) {
  let capturas;
  if (pastaCapturasRelease) {
    capturas = resolve(pastaCapturasRelease);
  } else if (gerarCapturas) {
    await mkdir(resolve('.test-build'), { recursive: true });
    capturas = await mkdtemp(resolve('.test-build', 'demo-'));
  }
  async function salvarCaptura(nome) {
    if (!capturas) return;
    if (pastaCapturasRelease && !capturasRelease.has(nome)) return;
    const imagem = await primeiro('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
    });
    const dados = Buffer.from(imagem.data, 'base64');
    if (pastaCapturasRelease) validarCapturaRelease(nome, dados);
    await writeFile(resolve(capturas, nome), dados, { flag: 'wx' });
  }
  let combinacoesDemonstracao = 0;
  for (const tema of ['escuro', 'claro']) {
    await avaliar(
      primeiro,
      `if (document.documentElement.dataset.tema !== ${JSON.stringify(tema)}) { document.querySelector('.cash-perfil-abrir').click(); document.querySelector('.cash-tema-alternar').click(); }`,
    );
    await esperar(
      primeiro,
      `document.documentElement.dataset.tema === ${JSON.stringify(tema)}`,
      'Tema da captura não aplicado',
    );
    const coresTema =
      tema === 'claro'
        ? {
            fundo: 'rgb(246, 246, 247)',
            cabecalho: 'rgb(250, 250, 251)',
            superficie: '#ffffff',
            acao: '#7045c4',
            selecao: '#eee8f7',
            chrome: '#f6f6f7',
          }
        : {
            fundo: 'rgb(18, 18, 20)',
            cabecalho: 'rgb(25, 25, 28)',
            superficie: '#202024',
            acao: '#b69af7',
            selecao: '#30283e',
            chrome: '#121214',
          };
    assert.ok(
      await avaliar(
        primeiro,
        `(() => {
        const cores = ${JSON.stringify(coresTema)};
        const estilo = getComputedStyle(document.documentElement);
        return getComputedStyle(document.body).backgroundColor === cores.fundo &&
          getComputedStyle(document.querySelector('.cash-header')).backgroundColor === cores.cabecalho &&
          estilo.getPropertyValue('--superficie').trim() === cores.superficie &&
          estilo.getPropertyValue('--acao-primaria').trim() === cores.acao &&
          estilo.getPropertyValue('--fundo-selecao').trim() === cores.selecao &&
          document.querySelector('meta[name="theme-color"]').content === cores.chrome;
      })()`,
      ),
      'Contrato de cores Obsidian Violet: ' + tema,
    );
    await navegar('Configurações');
    await esperar(
      primeiro,
      `!!document.querySelector('a[href$="#aparencia"]')`,
      'Aparência indisponível',
    );
    await avaliar(primeiro, `document.querySelector('a[href$="#aparencia"]').click()`);
    await esperar(
      primeiro,
      `document.querySelector('#tema-${tema}')?.checked && !document.querySelector('#navegacao-dock')`,
      'Aparência não reflete tema atual',
    );
    for (const largura of [320, 390, 1440, 3440]) {
      await primeiro('Emulation.setDeviceMetricsOverride', {
        width: largura,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport de Aparência não aplicado');
      assert.ok(
        await avaliar(
          primeiro,
          `(() => {
          const paineis = [...document.querySelectorAll('#aparencia > app-painel.cash-panel')];
          const referencia = getComputedStyle(document.querySelector('#restaurar-dados'));
          if (paineis.length !== 2) return false;
          const [tema, movimento] = paineis.map(painel => painel.getBoundingClientRect());
          return paineis.every(painel => {
            const estilo = getComputedStyle(painel);
            const caixa = painel.getBoundingClientRect();
            return estilo.backgroundColor === referencia.backgroundColor &&
              estilo.borderRadius === referencia.borderRadius &&
              estilo.borderTopWidth === referencia.borderTopWidth &&
              estilo.paddingInlineStart === referencia.paddingInlineStart &&
              caixa.width > 0 && painel.scrollWidth <= painel.clientWidth + 1 &&
              caixa.right <= document.documentElement.clientWidth + 1 &&
              [...painel.querySelectorAll('label')].every(rotulo => rotulo.getBoundingClientRect().height >= 44);
          }) && Math.abs(tema.width - movimento.width) <= 1 && movimento.top >= tema.bottom + 16;
        })()`,
        ),
        'Painéis de Aparência divergentes: ' + tema + '/' + largura,
      );
      if (largura === 390 || largura === 1440)
        await salvarCaptura('aparencia-paineis-' + largura + '-' + tema + '.png');
    }
    await navegar('Dashboard');
    await esperar(
      primeiro,
      "!!document.querySelector('app-dashboard-page')",
      'Início indisponível para captura',
    );
    for (const largura of [390, 1440]) {
      await primeiro('Emulation.setDeviceMetricsOverride', {
        width: largura,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport do popover não aplicado');
      for (const painel of ['busca', 'perfil']) {
        const seletor = JSON.stringify('.cash-' + painel + '-abrir');
        await avaliar(
          primeiro,
          `document.querySelector(${seletor}).focus(); document.querySelector(${seletor}).click()`,
        );
        await esperar(
          primeiro,
          `!!document.querySelector('#cash-${painel}:popover-open')`,
          'Popover indisponível',
        );
        await aguardar(200);
        await salvarCaptura(painel + '-' + largura + '-' + tema + '.png');
        await avaliar(primeiro, `document.querySelector('#cash-${painel}').hidePopover()`);
      }
    }
    assert.ok(
      await avaliar(
        primeiro,
        `(() => {
        const rodape = document.querySelector('.cash-rodape');
        const estado = rodape.querySelector('[data-conexao]');
        return rodape.checkVisibility() && rodape.getBoundingClientRect().height <= 44 &&
          estado.dataset.conexao === (navigator.onLine ? 'online' : 'offline') &&
          !!rodape.querySelector('a[href$="#backup-dados"]');
      })()`,
      ),
      'Barra de estado fora do contrato',
    );
    await avaliar(
      primeiro,
      "Object.defineProperty(navigator, 'onLine', { configurable: true, value: false }); window.dispatchEvent(new Event('offline'))",
    );
    await esperar(
      primeiro,
      "document.querySelector('[data-conexao]').dataset.conexao === 'offline'",
      'Rodapé não indicou offline',
    );
    await avaliar(
      primeiro,
      "Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); window.dispatchEvent(new Event('online'))",
    );
    await esperar(
      primeiro,
      "document.querySelector('[data-conexao]').dataset.conexao === 'online'",
      'Rodapé não indicou online',
    );
    await avaliar(
      primeiro,
      "delete navigator.onLine; window.dispatchEvent(new Event(navigator.onLine ? 'online' : 'offline'))",
    );
    for (const painel of ['atalhos', 'versao']) {
      await avaliar(
        primeiro,
        `document.querySelector('[popovertarget="cash-rodape-${painel}"]').focus(); document.querySelector('[popovertarget="cash-rodape-${painel}"]').click()`,
      );
      await esperar(
        primeiro,
        `!!document.querySelector('#cash-rodape-${painel}:popover-open')`,
        'Popover do rodapé indisponível',
      );
      await aguardar(200);
      assert.ok(
        await avaliar(
          primeiro,
          `(() => {
          const r = document.querySelector('#cash-rodape-${painel}').getBoundingClientRect();
          return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= document.querySelector('.cash-rodape').getBoundingClientRect().top;
        })()`,
        ),
        'Popover do rodapé encobre barra de estado',
      );
      if (painel === 'versao') {
        assert.equal(
          await avaliar(
            primeiro,
            "document.querySelector('#cash-rodape-versao [data-build-commit]')?.getAttribute('data-build-commit') ?? null",
          ),
          buildEsperado.commit,
        );
      }
      await salvarCaptura('rodape-' + painel + '-' + tema + '.png');
      await avaliar(primeiro, `document.querySelector('#cash-rodape-${painel}').hidePopover()`);
    }
    for (const [rotulo, rota, evidencia] of [
      ['Dashboard', 'dashboard', null],
      ['Transações', 'transacoes', 'Mercado exemplo'],
      ['Fixos', 'fixos', 'Moradia exemplo'],
      ['Carteira', 'carteira', 'Cartão exemplo'],
      ['Planejamento', 'planejamento', '20%'],
      ['Configurações', 'configuracoes', null],
    ]) {
      await navegar(rotulo);
      await esperar(
        primeiro,
        'location.pathname === ' + JSON.stringify(base + rota),
        'Rota incorreta: ' + rota,
      );
      await esperar(
        primeiro,
        '!!document.querySelector(' + JSON.stringify('app-' + rota + '-page') + ')',
        'Rota indisponível',
      );
      if (evidencia)
        await esperar(
          primeiro,
          'document.querySelector("main")?.innerText.includes(' + JSON.stringify(evidencia) + ')',
          'Dados fictícios ausentes: ' + rota,
        );
      for (const largura of [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560, 3440]) {
        await primeiro('Emulation.setDeviceMetricsOverride', {
          width: largura,
          height: 900,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport não aplicado');
        await aguardarLayoutEstavel(primeiro, rota + '/' + largura + '/' + tema);
        assert.ok(
          await avaliar(primeiro, 'document.documentElement.scrollWidth <= innerWidth + 1'),
          'Overflow na demonstração: ' + rota + '/' + largura,
        );
        assert.ok(
          await avaliar(
            primeiro,
            `(() => {
            const cabecalho = document.querySelector('header.cash-header');
            const rodape = document.querySelector('footer.cash-rodape');
            const acoes = [...cabecalho.querySelectorAll('.cash-header-acoes button')];
            const limiteRodape = rodape.getBoundingClientRect();
            const rodapeCorreto = innerWidth < 768
              ? !rodape.checkVisibility()
              : rodape.checkVisibility() && limiteRodape.top >= 0 && limiteRodape.bottom <= innerHeight + 1 &&
                rodape.querySelector('[data-versao]').textContent.trim() === ${JSON.stringify(versaoEsperada)};
            return rodapeCorreto &&
              acoes.every((botao) => {
                const r = botao.getBoundingClientRect();
                return r.width >= 44 && r.height >= 44 && r.right <= document.documentElement.clientWidth + 1;
              });
          })()`,
          ),
          'Cabeçalho ou rodapé fora da estrutura: ' + rota + '/' + largura,
        );
        const medidas = await avaliar(
          primeiro,
          `(() => {
            const main = document.querySelector('main');
            const pagina = main.querySelector('app-' + ${JSON.stringify(rota)} + '-page > section');
            const limite = main.getBoundingClientRect();
            const quadro = pagina.getBoundingClientRect();
            const botoes = [...pagina.querySelectorAll('.cash-botao, .cash-acao-principal, .cash-acao-secundaria')]
              .filter((botao) => botao.checkVisibility())
              .map((botao) => [botao.getBoundingClientRect().height, getComputedStyle(botao).fontSize]);
            return {
              botoes,
              desalinhamento: Math.abs((quadro.left - limite.left) - (limite.right - quadro.right)),
              larguraPagina: quadro.width,
              margemMain: Math.abs(parseFloat(getComputedStyle(main).marginLeft) - parseFloat(getComputedStyle(main).marginRight)),
            };
          })()`,
        );
        assert.ok(
          medidas.botoes.every(([altura, fonte]) => altura >= 44 && fonte === '14px'),
          'Botão fora do padrão: ' + rota + '/' + largura,
        );
        if (largura === 3440) {
          assert.ok(
            medidas.margemMain <= 2 && medidas.desalinhamento <= 2,
            'Área de leitura desalinhada: ' + rota,
          );
          assert.ok(medidas.larguraPagina <= 1440, 'Área de leitura larga demais: ' + rota);
        }
        if (rota === 'carteira' && largura === 1440) {
          await primeiro('Emulation.setDeviceMetricsOverride', {
            width: 1440,
            height: 768,
            deviceScaleFactor: 1,
            mobile: false,
          });
          await avaliar(
            primeiro,
            'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))',
          );
          await avaliar(primeiro, "document.querySelector('.cash-rolagem').scrollTop = 0");
          assert.ok(
            await avaliar(
              primeiro,
              "document.querySelector('.cash-rodape').getBoundingClientRect().bottom <= innerHeight + 1",
            ),
            'Rodapé da Carteira não visível no desktop de 768px de altura',
          );
          await avaliar(
            primeiro,
            "document.querySelector('.cash-rolagem').scrollTo(0, document.querySelector('.cash-rolagem').scrollHeight)",
          );
          assert.ok(
            await avaliar(
              primeiro,
              "document.querySelector('.cash-rodape').getBoundingClientRect().top >= document.querySelector('main').getBoundingClientRect().bottom - 1",
            ),
            'Rodapé encobre conteúdo final da Carteira',
          );
          await primeiro('Emulation.setDeviceMetricsOverride', {
            width: 1440,
            height: 900,
            deviceScaleFactor: 1,
            mobile: false,
          });
          await avaliar(primeiro, "document.querySelector('.cash-rolagem').scrollTop = 0");
        }
        if (rota === 'dashboard') {
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
              const quadro = document.querySelector('.cash-resumo-inicial').getBoundingClientRect();
              const resumo = document.querySelector('.cash-resumo-principal').getBoundingClientRect();
              const modos = document.querySelector('.cash-dashboard-modos').getBoundingClientRect();
              const lista = document.querySelector('.cash-dashboard-lista').getBoundingClientRect();
              return resumo.bottom <= modos.top + 1 && modos.bottom <= lista.top + 1 &&
                [resumo, modos, lista].every(r => Math.abs(r.left - quadro.left) <= 2 && Math.abs(r.right - quadro.right) <= 2);
            })()`,
            ),
            'Resumo, modos e movimentações devem ocupar linhas consecutivas: ' +
              largura +
              '/' +
              tema,
          );
        }
        if (rota === 'dashboard' && largura < 390) {
          const seletor = "document.querySelector('#dashboard-visao-compacta')";
          await esperar(primeiro, seletor + '?.checkVisibility()', 'Seletor compacto ausente');
          await avaliar(
            primeiro,
            seletor + ".value = 'gastos'; " + seletor + ".dispatchEvent(new Event('change'))",
          );
          await esperar(
            primeiro,
            "document.querySelector('[data-analise-ativa]')?.dataset.analiseAtiva === 'categorias'",
            'Seletor compacto não abriu Gastos',
          );
          await avaliar(
            primeiro,
            seletor + ".value = 'lista'; " + seletor + ".dispatchEvent(new Event('change'))",
          );
          await esperar(
            primeiro,
            "!!document.querySelector('.cash-dashboard-lista')",
            'Seletor compacto não retornou às movimentações',
          );
        }
        if (rota === 'dashboard' && largura >= 390) {
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const barra = document.querySelector('.cash-dashboard-modos');
                const botoes = [...barra.querySelectorAll(':scope > :is(button, a)')];
                return barra.scrollWidth <= barra.clientWidth + 1 && botoes.every(botao => {
                  const texto = [...botao.querySelectorAll('span')].find(item => item.checkVisibility());
                  if (!texto) return false;
                  const faixa = document.createRange();
                  faixa.selectNodeContents(texto);
                  const caixa = botao.getBoundingClientRect();
                  const partes = [...faixa.getClientRects()];
                  return partes.length === 1 && partes.every(parte =>
                    parte.left >= caixa.left && parte.right <= caixa.right);
                });
              })()`,
            ),
            'Rótulos da navegação devem caber em uma linha: ' + largura + '/' + tema,
          );
        }
        if (largura <= 390) {
          if (['transacoes', 'carteira', 'fixos', 'planejamento'].includes(rota)) {
            assert.ok(
              await avaliar(
                primeiro,
                `(() => {
                const cabecalho = document.querySelector('.cash-cabecalho-compacto');
                const titulo = cabecalho.querySelector('h1').getBoundingClientRect();
                const acao = cabecalho.querySelector('button').getBoundingClientRect();
                const alinhado = innerWidth <= 359
                  ? titulo.bottom <= acao.top + 1
                  : titulo.right <= acao.left && Math.abs((titulo.top + titulo.bottom) - (acao.top + acao.bottom)) <= 2;
                return alinhado && acao.height >= 44;
              })()`,
              ),
              'Composição do título e ação incorreta em ' + rota + '/' + largura,
            );
          }
          // Medir texto renderizado por palavra, não apenas o tamanho do contêiner.
          const palavrasDivididas = await avaliar(
            primeiro,
            `(() => {
              const seletores = 'main h1, .cash-historico-modos button, .cash-configuracoes-abas a';
              const erros = [];
              for (const elemento of document.querySelectorAll(seletores)) {
                if (!elemento.checkVisibility()) continue;
                const walker = document.createTreeWalker(elemento, NodeFilter.SHOW_TEXT);
                for (let no = walker.nextNode(); no; no = walker.nextNode()) {
                  for (const palavra of no.textContent.matchAll(/\\S+/g)) {
                    const intervalo = document.createRange();
                    intervalo.setStart(no, palavra.index);
                    intervalo.setEnd(no, palavra.index + palavra[0].length);
                    const retangulos = Array.from(intervalo.getClientRects()).filter(r => r.width > 0);
                    const linhas = new Set(retangulos.map(r => Math.round(r.top)));
                    if (linhas.size > 1) erros.push(palavra[0]);
                  }
                }
              }
              return erros;
            })()`,
          );
          assert.deepEqual(
            palavrasDivididas,
            [],
            'Palavras quebradas no layout: ' + rota + '/' + largura + '/' + tema,
          );
          const seletor = {
            dashboard: '.cash-recentes li',
            transacoes: '.cash-lista-item',
            planejamento: 'progress',
          }[rota];
          if (seletor) {
            await avaliar(primeiro, 'window.scrollTo(0, 0)');
            const limite = rota === 'transacoes' ? 550 : 760;
            const posicao = await avaliar(
              primeiro,
              `(() => {
                const item = document.querySelector(${JSON.stringify(seletor)});
                return item?.getBoundingClientRect().top ?? null;
              })()`,
            );
            assert.ok(
              posicao > 0 && posicao <= limite,
              'Conteúdo principal abaixo do limite: ' +
                rota +
                '/' +
                largura +
                ' (' +
                posicao +
                ' px)',
            );
          }
        }
        if (auditoria && [390, 1440].includes(largura)) {
          await auditoria.auditar(primeiro, rota + '/' + largura + '/' + tema);
        }
        if (rota === 'transacoes' && [390, 1440].includes(largura)) {
          const botaoModo = (modo) =>
            `[...document.querySelectorAll('app-transacoes-page button')].find(botao => botao.textContent.trim() === ${JSON.stringify(modo)})`;
          const dia = "document.querySelector('.cash-mapa-consulta button')";
          await avaliar(primeiro, `${botaoModo('Combinado')}.click()`);
          await selecionarAnalise(primeiro, 'tendencias', 'intensidade');
          await esperar(primeiro, `!!${dia}`, 'O calendário não mostrou o dia com despesas');
          const ponto = await avaliar(
            primeiro,
            `(() => {
              const dia = ${dia};
              dia.scrollIntoView({ block: 'center', behavior: 'instant' });
              dia.focus({ preventScroll: true });
              const caixa = dia.getBoundingClientRect();
              return { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };
            })()`,
          );
          const pressionarEnter = async () => {
            await primeiro('Input.dispatchKeyEvent', {
              type: 'keyDown',
              key: 'Enter',
              code: 'Enter',
              text: '\r',
              windowsVirtualKeyCode: 13,
              nativeVirtualKeyCode: 13,
            });
            await primeiro('Input.dispatchKeyEvent', {
              type: 'keyUp',
              key: 'Enter',
              code: 'Enter',
              windowsVirtualKeyCode: 13,
            });
          };
          if (largura === 390) {
            await primeiro('Input.dispatchTouchEvent', {
              type: 'touchStart',
              touchPoints: [ponto],
            });
            await primeiro('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          } else {
            await pressionarEnter();
          }
          await esperar(
            primeiro,
            `${dia}?.getAttribute('aria-pressed') === 'true'`,
            'O calendário não aplicou o dia selecionado',
          );
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const dias = [...document.querySelectorAll('.cash-mapa-visual button[data-data]')];
                return dias.length >= 28 && dias.every(dia => {
                  const visivel = dia.querySelector('.cash-mapa-dia-texto')?.textContent.trim();
                  const contexto = dia.querySelector('.sr-only')?.textContent.trim();
                  const valor = dia.querySelector('.cash-mapa-dia-valor');
                  const temRegistro = dia.dataset.intensidade !== '0';
                  return !dia.hasAttribute('aria-label') && !dia.hasAttribute('aria-labelledby') &&
                    !!visivel && !!contexto && (temRegistro ? valor?.textContent.includes('R$') &&
                      (innerWidth < 768 ? valor.getBoundingClientRect().width <= 1 :
                        valor.scrollWidth <= dia.clientWidth) : contexto.includes('Sem registros'));
                });
              })()`,
            ),
            'Calendário deve preservar nome nativo, valor visível e contexto da data',
          );
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                const luminancia = cor => {
                  ctx.clearRect(0, 0, 1, 1);
                  ctx.fillStyle = cor;
                  ctx.fillRect(0, 0, 1, 1);
                  const canais = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)
                    .map(canal => canal / 255)
                    .map(canal => canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4);
                  return canais[0] * 0.2126 + canais[1] * 0.7152 + canais[2] * 0.0722;
                };
                const dias = [...document.querySelectorAll('.cash-mapa-visual button[data-data]')];
                if (!ctx || !dias.some(dia => dia.getAttribute('aria-pressed') === 'true')) return false;
                return dias.every(dia => {
                  const fundo = luminancia(getComputedStyle(dia).backgroundColor);
                  return [...dia.querySelectorAll('.cash-mapa-dia-texto, .cash-mapa-dia-valor')].every(texto => {
                    const frente = luminancia(getComputedStyle(texto).color);
                    return (Math.max(fundo, frente) + 0.05) / (Math.min(fundo, frente) + 0.05) >= 4.5;
                  });
                });
              })()`,
            ),
            'Contraste insuficiente nos dias do calendário, incluindo o dia selecionado',
          );
          await auditoria?.auditar(primeiro, 'transacoes/calendario/' + largura + '/' + tema);
          await salvarCaptura('transacoes-calendario-' + largura + '-' + tema + '.png');
          await avaliar(primeiro, `${dia}.focus({ preventScroll: true })`);
          await pressionarEnter();
          await esperar(
            primeiro,
            `${dia}?.getAttribute('aria-pressed') === 'false' && document.activeElement === ${dia}`,
            'O calendário não removeu a seleção com foco preservado',
          );
          await avaliar(primeiro, `${botaoModo('Últimos 4 meses')}.click()`);
          await esperar(
            primeiro,
            "document.querySelectorAll('.cash-mapa-historico .cash-mapa-mes').length === 4",
            'Mapa histórico não exibiu os quatro meses',
          );
          const seletorDia = "document.querySelector('.cash-mapa-historico button[data-data]')";
          const dataHistorica = await avaliar(primeiro, seletorDia + '.dataset.data');
          assert.ok(dataHistorica, 'Mapa histórico não oferece um dia consultável');
          await avaliar(primeiro, seletorDia + '.focus()');
          await pressionarEnter();
          await esperar(
            primeiro,
            `${seletorDia}.getAttribute('aria-pressed') === 'true' && document.activeElement === ${seletorDia} && document.querySelector('[data-dia-consultado]')?.dataset.diaConsultado === ${JSON.stringify(dataHistorica)} && document.querySelectorAll('.cash-mapa-historico .cash-mapa-mes').length === 4`,
            'Mapa histórico perdeu contexto ao selecionar outro mês',
          );
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const meses = [...document.querySelectorAll('.cash-mapa-historico .cash-mapa-mes')];
                const mapa = document.querySelector('.cash-mapa-visual');
                return meses.every(mes => mes.querySelectorAll('button[tabindex="0"]').length === 1) &&
                  mapa.scrollWidth <= mapa.clientWidth + 1 && !document.querySelector('#dia-mapa');
              })()`,
            ),
            'Mapa histórico criou paradas de teclado excessivas ou overflow',
          );
          await auditoria?.auditar(primeiro, 'transacoes/mapa-historico/' + largura + '/' + tema);
          await avaliar(
            primeiro,
            "document.querySelector('.cash-mapa-visual').scrollIntoView({ block: 'center', behavior: 'instant' })",
          );
          await salvarCaptura('transacoes-mapa-historico-' + largura + '-' + tema + '.png');
          await pressionarEnter();
          await esperar(
            primeiro,
            `${seletorDia}.getAttribute('aria-pressed') === 'false' && document.activeElement === ${seletorDia} && !document.querySelector('[data-dia-consultado]')`,
            'Mapa histórico não removeu a seleção com foco preservado',
          );
          await avaliar(
            primeiro,
            `${botaoModo('Limpar filtros')}?.click(); ${botaoModo('Lista')}.click(); scrollTo(0, 0)`,
          );
        }
        if (rota === 'transacoes') {
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const barra = document.querySelector('.cash-filtros-barra');
                return barra && (!barra.matches(':empty') || getComputedStyle(barra).display === 'none');
              })()`,
            ),
            'Barra vazia de filtros ocupa espaço em ' + largura + '/' + tema,
          );
        }
        await salvarCaptura(rota + '-' + largura + '-' + tema + '.png');
        if (rota === 'planejamento' && [390, 1440].includes(largura)) {
          await esperar(
            primeiro,
            "document.querySelector('#abrir-simulador')?.checkVisibility() && !document.querySelector('app-simulador-objetivo')",
            'Simulador deve estar disponível sem ocupar a página',
          );
          const abrirSimulador = "document.querySelector('#abrir-simulador')";
          const dialogoSimulador = "document.querySelector('#painel-simulador > dialog[open]')";
          await avaliar(primeiro, abrirSimulador + '.focus(); ' + abrirSimulador + '.click()');
          await esperar(
            primeiro,
            '!!' + dialogoSimulador + "?.querySelector('#percentual-simulado')",
            'Simulador não abriu no diálogo',
          );
          await aguardarLayoutEstavel(primeiro, 'planejamento/simulador/' + largura + '/' + tema);
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const caixa = ${dialogoSimulador}.getBoundingClientRect();
                return caixa.left >= -1 && caixa.right <= innerWidth + 1 &&
                  caixa.top >= -1 && caixa.bottom <= innerHeight + 1;
              })()`,
            ),
            'Diálogo do simulador excedeu a área visível',
          );
          await auditoria?.auditar(primeiro, 'planejamento/simulador/' + largura + '/' + tema);
          const faixa = "document.querySelector('#percentual-simulado')";
          const curva = "document.querySelector('.simulador-projecao')";
          const ajustar = (valor) =>
            `${faixa}.value = ${valor}; ${faixa}.dispatchEvent(new Event('input', { bubbles: true }))`;
          const capturarMovimento = (etapa) =>
            salvarCaptura(`simulador-${etapa}-${largura}-${tema}.png`);
          const movimento = (value) =>
            primeiro('Emulation.setEmulatedMedia', {
              features: [{ name: 'prefers-reduced-motion', value }],
            });
          await movimento('no-preference');
          await esperar(
            primeiro,
            "document.documentElement.dataset.movimento === 'completo'",
            'Movimento completo indisponível',
          );
          await avaliar(
            primeiro,
            `${faixa}.focus({ preventScroll: true }); ${curva}.scrollIntoView({ block: 'center', behavior: 'instant' })`,
          );
          await capturarMovimento('antes');
          await avaliar(primeiro, ajustar(30));
          await esperar(
            primeiro,
            `${curva}.getAnimations().length > 0`,
            'A curva não animou ao mudar o aporte',
          );
          await avaliar(
            primeiro,
            `for (const transicao of ${curva}.parentElement.getAnimations({ subtree: true })) { transicao.pause(); transicao.currentTime = 80; }`,
          );
          await capturarMovimento('durante');
          await avaliar(primeiro, `${ajustar(40)}; ${ajustar(50)}`);
          await esperar(
            primeiro,
            "document.querySelector('[data-simulador-prazo]').innerText.includes('4 meses')",
            'A curva não respondeu aos ajustes consecutivos',
          );
          await esperar(
            primeiro,
            `${curva}.getAnimations().length === 0 && document.activeElement === ${faixa}`,
            'O movimento não terminou com foco preservado',
          );
          await capturarMovimento('depois');
          await movimento('reduce');
          await esperar(
            primeiro,
            "document.documentElement.dataset.movimento === 'reduzido'",
            'Movimento reduzido indisponível',
          );
          await avaliar(primeiro, ajustar(70));
          await esperar(
            primeiro,
            "document.querySelector('[data-simulador-prazo]').innerText.includes('3 meses')",
            'Resultado indisponível com movimento reduzido',
          );
          assert.equal(await avaliar(primeiro, `${curva}.getAnimations().length`), 0);
          await capturarMovimento('reduzido');
          await avaliar(
            primeiro,
            "[...document.querySelectorAll('app-simulador-objetivo button')].find(botao => botao.textContent.includes('Restaurar simulação')).click(); scrollTo(0, 0)",
          );
          await movimento('no-preference');
          await clicarFundoDialogo(primeiro, dialogoSimulador, largura === 390);
          await esperar(
            primeiro,
            '!' +
              dialogoSimulador +
              ' && !document.querySelector("app-simulador-objetivo") && document.activeElement === ' +
              abrirSimulador,
            'Simulador não restaurou o foco ao fechar pelo fundo',
          );
          await avaliar(
            primeiro,
            "document.querySelector('#painel-objetivo').scrollIntoView({ block: 'start', behavior: 'instant' })",
          );
        }
        if (rota === 'planejamento' && largura === 390) {
          await avaliar(primeiro, "document.querySelector('#editar-planejamento').click()");
          await esperar(
            primeiro,
            "document.querySelector('#edicao-planejamento dialog')?.open && document.querySelector('#editar-planejamento')?.getAttribute('aria-expanded') === 'true'",
            'Edição de metas não foi exibida',
          );
          assert.equal(
            await avaliar(
              primeiro,
              "getComputedStyle(document.querySelector('#metaEconomiaPorcentagem')).accentColor",
            ),
            'rgb(168, 85, 247)',
            'Cor do controle de percentual divergente em ' + tema,
          );
          await aguardarLayoutEstavel(primeiro, 'planejamento/edicao/390/' + tema);
          await auditoria?.auditar(primeiro, 'planejamento/edicao/390/' + tema);
          await salvarCaptura('planejamento-edicao-390-' + tema + '.png');
          await clicarFundoDialogo(
            primeiro,
            "document.querySelector('#edicao-planejamento dialog[open]')",
            true,
          );
          await esperar(
            primeiro,
            "!document.querySelector('#edicao-planejamento dialog')?.open && document.querySelector('#editar-planejamento')?.getAttribute('aria-expanded') === 'false'",
            'Modal de metas não fechou pelo fundo',
          );
        }
        if (largura === 390 && ['transacoes', 'fixos'].includes(rota)) {
          const periodo = "document.querySelector('.cash-periodo-aplicado').textContent.trim()";
          const inicial = await avaliar(primeiro, periodo);
          const abrir = "document.querySelector('app-botao-filtros button').click()";
          const aplicar =
            "document.querySelector('.cash-dialogo-rodape .cash-acao-principal').click()";
          await avaliar(primeiro, abrir);
          await esperar(
            primeiro,
            "!!document.querySelector('.cash-filtro-periodo app-input-data')",
            'Mês ausente nos filtros: ' + rota,
          );
          await avaliar(
            primeiro,
            'document.querySelector(\'.cash-filtro-periodo button[aria-label="Mês anterior"]\').click()',
          );
          assert.equal(
            await avaliar(primeiro, periodo),
            inicial,
            'Período publicado durante edição: ' + rota,
          );
          await avaliar(primeiro, aplicar);
          await esperar(
            primeiro,
            periodo + ' !== ' + JSON.stringify(inicial),
            'Mês anterior não aplicado: ' + rota,
          );
          await avaliar(primeiro, abrir);
          await esperar(
            primeiro,
            "!!document.querySelector('.cash-dialogo-rodape .cash-acao-secundaria')",
            'Limpar indisponível: ' + rota,
          );
          await avaliar(
            primeiro,
            "document.querySelector('.cash-dialogo-rodape .cash-acao-secundaria').click()",
          );
          await avaliar(primeiro, aplicar);
          await esperar(
            primeiro,
            periodo + ' === ' + JSON.stringify(inicial),
            'Mês atual não restaurado: ' + rota,
          );
        }
        if (rota === 'configuracoes' && largura === 390) {
          const abas = await avaliar(
            primeiro,
            `Array.from(document.querySelectorAll('.cash-configuracoes-abas a'), link => link.hash.slice(1))`,
          );
          assert.deepEqual(
            abas,
            ['backup-dados', 'restaurar-dados', 'aparencia', 'notificacoes', 'sobre'],
            'Seções de Configurações divergentes',
          );
          // Visitar todas as seções e retornar à inicial, sem manter uma segunda lista parcial.
          for (const aba of [...abas.slice(1), abas[0]]) {
            await avaliar(
              primeiro,
              `document.querySelector('.cash-configuracoes-abas a[href$="#${aba}"]').click()`,
            );
            await esperar(
              primeiro,
              `(() => {
                const painel = document.getElementById(${JSON.stringify(aba)});
                const visiveis = [...document.querySelectorAll('.cash-configuracoes > .cash-configuracoes-coluna')].filter(secao => secao.checkVisibility());
                const atuais = [...document.querySelectorAll('.cash-configuracoes-abas a[aria-current="location"]')];
                return painel?.checkVisibility() && visiveis.length === 1 && visiveis[0].contains(painel) && atuais.length === 1 && atuais[0].hash === '#' + ${JSON.stringify(aba)};
              })()`,
              'Seção ativa ou exclusividade de Ajustes incorreta: ' + aba,
            );
            if (aba === 'sobre') {
              assert.equal(
                await avaliar(
                  primeiro,
                  "document.querySelector('#sobre [data-versao]').textContent.trim()",
                ),
                versaoEsperada,
              );
              assert.equal(
                await avaliar(
                  primeiro,
                  "document.querySelector('#sobre [data-build-commit]')?.getAttribute('data-build-commit') ?? null",
                ),
                buildEsperado.commit,
              );
              assert.equal(
                await avaliar(
                  primeiro,
                  "document.querySelector('#sobre [data-build-execucao]')?.getAttribute('data-build-execucao') ?? null",
                ),
                buildEsperado.execucao,
              );
            }
            if (aba !== 'backup-dados') {
              await auditoria?.auditar(primeiro, 'configuracoes/' + aba + '/390/' + tema);
              await salvarCaptura('configuracoes-' + aba + '-390-' + tema + '.png');
            }
          }
        }
        if (rota === 'configuracoes' && [390, 1440].includes(largura)) {
          const abrirSenha =
            "Array.from(document.querySelectorAll('#backup-dados button')).find(b => b.textContent.trim() === 'Criar backup')";
          const dialogoSenhaDemo = "document.querySelector('app-senha-backup dialog[open]')";
          const coresProgresso = `Array.from(
            (${dialogoSenhaDemo}).querySelectorAll('.cash-senha-progresso div > span'),
            etapa => getComputedStyle(etapa).backgroundColor
          )`;
          await avaliar(primeiro, abrirSenha + '.focus(); ' + abrirSenha + '.click()');
          await esperar(
            primeiro,
            "!!document.getElementById('senha-backup-manual')",
            'Jornada indisponível na demonstração',
          );
          await aguardarLayoutEstavel(primeiro, 'backup/jornada/' + largura + '/' + tema);
          if (
            !(await avaliar(
              primeiro,
              `(() => {
              const progresso = document.querySelector('app-senha-backup dialog[open] .cash-senha-progresso');
              return progresso?.getAttribute('role') === 'group'
                && progresso.getAttribute('aria-label') === 'Progresso da criação'
                && progresso.querySelector('.cash-senha-estado')?.textContent.trim() === 'Etapa 1 de 2'
                && progresso.querySelector('div')?.getAttribute('aria-hidden') === 'true';
            })()`,
            ))
          )
            throw new Error('Semântica inválida no progresso da senha: etapa 1');
          const coresPrimeiraEtapa = await avaliar(primeiro, coresProgresso);
          assert.equal(coresPrimeiraEtapa.length, 2);
          assert.notEqual(
            coresPrimeiraEtapa[0],
            coresPrimeiraEtapa[1],
            'A etapa ativa precisa ter destaque visual',
          );
          await auditoria?.auditar(primeiro, 'backup/jornada-criacao/' + largura + '/' + tema);
          await salvarCaptura('backup-jornada-criacao-' + largura + '-' + tema + '.png');
          await avaliar(
            primeiro,
            `(() => {
              const campo = document.getElementById('senha-backup-manual');
              campo.value = 'Senha fictícia exclusiva demo 27!';
              campo.dispatchEvent(new Event('input', { bubbles: true }));
            })()`,
          );
          const continuar = dialogoSenhaDemo + ".querySelector('button[type=submit]')";
          await esperar(
            primeiro,
            '!' + continuar + '.disabled',
            'Requisitos não habilitaram continuação na demonstração',
          );
          await avaliar(primeiro, continuar + '.click()');
          await esperar(
            primeiro,
            "!!document.getElementById('confirmar-senha-backup-manual')",
            'Confirmação não abriu na demonstração',
          );
          await aguardarLayoutEstavel(primeiro, 'backup/confirmacao/' + largura + '/' + tema);
          if (
            !(await avaliar(
              primeiro,
              `(() => {
              const progresso = document.querySelector('app-senha-backup dialog[open] .cash-senha-progresso');
              return progresso?.getAttribute('role') === 'group'
                && progresso.getAttribute('aria-label') === 'Progresso da criação'
                && progresso.querySelector('.cash-senha-estado')?.textContent.trim() === 'Etapa 2 de 2'
                && progresso.querySelector('div')?.getAttribute('aria-hidden') === 'true';
            })()`,
            ))
          )
            throw new Error('Semântica inválida no progresso da senha: etapa 2');
          assert.deepEqual(
            await avaliar(primeiro, coresProgresso),
            [coresPrimeiraEtapa[0], coresPrimeiraEtapa[0]],
            'As duas etapas devem ter destaque visual na confirmação',
          );
          await auditoria?.auditar(primeiro, 'backup/jornada-confirmacao/' + largura + '/' + tema);
          await salvarCaptura('backup-jornada-confirmacao-' + largura + '-' + tema + '.png');
          await avaliar(
            primeiro,
            dialogoSenhaDemo + ".dispatchEvent(new Event('cancel', { cancelable: true }))",
          );
          await esperar(
            primeiro,
            '!' + dialogoSenhaDemo + ' && document.activeElement === ' + abrirSenha,
            'Jornada não restaurou foco na demonstração',
          );
        }
        if (rota === 'dashboard' && [390, 1440].includes(largura)) {
          await avaliar(
            primeiro,
            "document.querySelector('[data-dashboard-modo=analise]').click()",
          );
          await esperar(
            primeiro,
            "!!document.querySelector('.cash-dashboard-analise .apexcharts-svg') && !document.querySelector('.cash-recentes')",
            'Análise não apareceu no lugar das movimentações',
          );
          await aguardarLayoutEstavel(primeiro, 'dashboard/analise/' + largura + '/' + tema);
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const principal = [...document.querySelectorAll('.cash-dashboard-modos > :is(button, a)')];
                const caixas = principal.map(item => item.getBoundingClientRect());
                const selecionados = principal.filter(item =>
                  item.getAttribute('aria-pressed') === 'true' || item.getAttribute('aria-current') === 'page');
                const rotulos = innerWidth >= 768
                  ? ['Movimentações', 'Visão geral', 'Gastos', 'Tendências', 'Indicadores']
                  : ['Registros', 'Geral', 'Gastos', 'Tendências', 'Indicadores'];
                return principal.length === 5 && selecionados.length === 1 &&
                  !document.querySelector('.cash-dashboard-analise .central-analises-grupos') &&
                  principal.every((item, i) => item.innerText.trim() === rotulos[i] &&
                    !item.hasAttribute('aria-label') && !item.hasAttribute('aria-labelledby') &&
                    !!item.querySelector('svg[aria-hidden=true]')) &&
                  caixas.every(caixa => caixa.height >= 44 && Math.abs(caixa.top - caixas[0].top) <= 1);
              })()`,
            ),
            'Navegação unificada inválida em ' + largura + '/' + tema,
          );
          const mesAnalise = "document.querySelector('#evolucao-mes')";
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const controle = ${mesAnalise};
                const caixa = controle.getBoundingClientRect();
                const seta = controle.querySelector('svg').getBoundingClientRect();
                return caixa.width <= 193 && caixa.height >= 44 &&
                  seta.left > caixa.left + caixa.width / 2 &&
                  Math.abs(seta.top + seta.height / 2 - caixa.top - caixa.height / 2) <= 2;
              })()`,
            ),
            'Seletor do mês não está compacto e alinhado',
          );
          await avaliar(primeiro, mesAnalise + '.focus(); ' + mesAnalise + '.click()');
          await esperar(
            primeiro,
            "document.querySelectorAll('#evolucao-mes-opcoes[open] button[data-valor]').length === 6",
            'Seletor não apresentou as seis competências',
          );
          await avaliar(
            primeiro,
            "document.querySelector('#evolucao-mes-opcoes[open]').dispatchEvent(new Event('cancel', { cancelable: true }))",
          );
          await esperar(
            primeiro,
            "!document.querySelector('#evolucao-mes-opcoes[open]') && document.activeElement === " +
              mesAnalise,
            'Seletor não restaurou o foco',
          );
          assert.ok(
            await avaliar(primeiro, 'document.documentElement.scrollWidth <= innerWidth + 1'),
            'Análise excedeu a largura em ' + largura,
          );
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
              const central = document.querySelector('.cash-dashboard-graficos');
              const painel = central.querySelector('[data-analise-ativa]');
              const composicao = painel.querySelector('.cash-evolucao-composicao');
              const [grafico, resumo] = [...composicao.children].map(item => item.getBoundingClientRect());
              const semOverflow = central.scrollWidth <= central.clientWidth + 1;
              const layout = innerWidth < 900 ? resumo.top >= grafico.bottom : resumo.left >= grafico.right;
              return semOverflow && layout && central.querySelectorAll('[data-analise-ativa]').length === 1 &&
                !central.querySelector('app-grafico-donut-apex, app-grafico-saldo-acumulado-apex');
            })()`,
            ),
            'Composição da análise ou isolamento da página incorretos em ' + largura,
          );
          await auditoria?.auditar(primeiro, 'dashboard/analise/' + largura + '/' + tema);
          await esperar(
            primeiro,
            "[...document.querySelectorAll('app-grafico-evolucao-financeira .apexcharts-marker')].some(marcador => marcador.getBBox().height > 0 && marcador.getBBox().width > 0)",
            'As movimentações de um mês isolado devem aparecer no gráfico de evolução',
          );
          const seletorDados =
            "document.querySelector('app-grafico-evolucao-financeira .cash-grafico-dados app-botao button')";
          const dialogoDados =
            "document.querySelector('app-grafico-evolucao-financeira app-dialogo-adaptativo dialog[open]')";
          await esperar(primeiro, '!!' + seletorDados, 'Alternativa textual ausente');
          await avaliar(primeiro, seletorDados + '.focus(); ' + seletorDados + '.click()');
          await esperar(
            primeiro,
            dialogoDados + "?.querySelectorAll('tbody tr').length > 0",
            'Tabela de dados indisponível',
          );
          await aguardarLayoutEstavel(
            primeiro,
            'alternativa textual/' + largura + '/' + tema,
            15_000,
          );
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
              const dialogo = ${dialogoDados};
              const tabela = dialogo.querySelector('table');
              const caixa = dialogo.getBoundingClientRect();
              const linhas = [...tabela.querySelectorAll('tbody tr')];
              const valores = linhas.map(linha => linha.querySelector('td')?.textContent.trim());
              return !!tabela.querySelector('caption') && tabela.querySelectorAll('thead th[scope=col]').length === 2 &&
                linhas.length === 12 && linhas.every((linha, indice) =>
                  linha.querySelector('th[scope=row]')?.textContent.trim().startsWith(indice < 6 ? 'Receitas — ' : 'Despesas — ')) &&
                valores.every(valor => valor === 'Sem registros' || valor?.includes('R$')) &&
                valores.some(valor => valor?.includes('R$')) && valores.includes('Sem registros') &&
                caixa.left >= -1 && caixa.right <= innerWidth + 1 && caixa.top >= -1 && caixa.bottom <= innerHeight + 1;
            })()`,
            ),
            'Dados tabulares ou geometria do diálogo incorretos',
          );
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
              const corpo = ${dialogoDados}.querySelector('.cash-dialogo-corpo');
              corpo.focus();
              return corpo.tabIndex === 0 && document.activeElement === corpo;
            })()`,
            ),
            'Área rolável da tabela não aceita foco de teclado',
          );
          await auditoria?.auditar(primeiro, 'dashboard/dados/' + largura + '/' + tema);
          await salvarCaptura('dashboard-dados-' + largura + '-' + tema + '.png');
          await clicarFundoDialogo(primeiro, dialogoDados, largura === 390);
          await esperar(
            primeiro,
            '!' + dialogoDados + ' && document.activeElement === ' + seletorDados,
            'Diálogo de dados não restaurou foco',
          );
          await salvarCaptura('dashboard-analise-' + largura + '-' + tema + '.png');
          const proxima = 'document.querySelector(\'[aria-label="Próxima análise"]\')';
          await avaliar(primeiro, proxima + '.focus()');
          await primeiro('Input.dispatchKeyEvent', {
            type: 'keyDown',
            key: 'ArrowRight',
            code: 'ArrowRight',
            windowsVirtualKeyCode: 39,
          });
          await primeiro('Input.dispatchKeyEvent', {
            type: 'keyUp',
            key: 'ArrowRight',
            code: 'ArrowRight',
            windowsVirtualKeyCode: 39,
          });
          await esperar(
            primeiro,
            "!!document.querySelector('[data-analise-ativa=saldo]') && document.activeElement === " +
              proxima,
            'Seta do teclado não trocou a análise com foco preservado',
          );
          await esperar(
            primeiro,
            "!!document.querySelector('app-grafico-saldo-acumulado-apex .apexcharts-svg')",
            'Saldo não renderizou após navegação',
          );
          await selecionarAnalise(primeiro, 'geral', 'evolucao');
          if (largura === 390) {
            await aguardarLayoutEstavel(primeiro, 'gesto de análise/' + tema);
            const ponto = await avaliar(
              primeiro,
              `(() => {
                const resumo = document.querySelector('.cash-evolucao-resumo');
                resumo.scrollIntoView({ block: 'center', behavior: 'instant' });
                const caixa = resumo.getBoundingClientRect();
                return { x: caixa.left + caixa.width * 0.75, y: caixa.top + 20 };
              })()`,
            );
            await primeiro('Input.dispatchTouchEvent', {
              type: 'touchStart',
              touchPoints: [ponto],
            });
            await primeiro('Input.dispatchTouchEvent', {
              type: 'touchMove',
              touchPoints: [{ x: ponto.x - 90, y: ponto.y }],
            });
            await primeiro('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await esperar(
              primeiro,
              "!!document.querySelector('[data-analise-ativa=saldo]')",
              'Deslize horizontal não mudou a análise',
            );
          }
          await selecionarAnalise(primeiro, 'tendencias', 'comparacao');
          await aguardarLayoutEstavel(primeiro, 'dashboard/comparacao/' + largura + '/' + tema);
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const painel = document.querySelector('app-analise-comparativa app-painel-grafico');
                if (!painel) return false;
                const caixa = painel.getBoundingClientRect();
                const pai = painel.parentElement.getBoundingClientRect();
                return getComputedStyle(painel).display !== 'inline' &&
                  painel.getClientRects().length === 1 &&
                  Math.abs(caixa.left - pai.left) <= 1 && Math.abs(caixa.width - pai.width) <= 1;
              })()`,
            ),
            'Painel de comparação não formou uma superfície única',
          );
          await selecionarAnalise(primeiro, 'gastos', 'categorias');
          const ranking = "document.querySelector('[data-analise-ranking]')";
          await esperar(primeiro, ranking + '?.checkVisibility()', 'Ranking indisponível');
          await avaliar(primeiro, ranking + '.focus(); ' + ranking + '.click()');
          await esperar(
            primeiro,
            "!!document.querySelector('app-top-categorias-apex .apexcharts-svg')",
            'Ranking de categorias não renderizou em ' + largura + '/' + tema,
          );
          await aguardarLayoutEstavel(
            primeiro,
            'rótulos de categorias/' + largura + '/' + tema,
            15_000,
          );
          // As animações SVG do ApexCharts não aparecem necessariamente em document.getAnimations().
          // Aguardar a montagem e exibição de todos os rótulos, sem confundir isso com aprovação.
          const seletorRotulos = 'app-top-categorias-apex .apexcharts-datalabels text';
          await esperar(
            primeiro,
            `(() => {
              const rotulos = [...document.querySelectorAll(${JSON.stringify(seletorRotulos)})].filter(el => el.textContent.trim());
              return rotulos.length === 4 && rotulos.every(el => {
                // SVG text não precisa ter uma caixa CSS própria para estar renderizado.
                const caixa = el.getBBox();
                const estilo = getComputedStyle(el);
                return caixa.width > 0 && caixa.height > 0 &&
                  estilo.visibility === 'visible' && estilo.display !== 'none' &&
                  !el.closest('.apexcharts-element-hidden');
              });
            })()`,
            'Rótulos das categorias não ficaram visíveis em ' + largura + '/' + tema,
          );
          const rotulos = await avaliar(
            primeiro,
            `(() => {
              return [...document.querySelectorAll(${JSON.stringify(seletorRotulos)})]
                .filter(el => el.textContent.trim()).map(el => {
                  const fundo = el.previousElementSibling;
                  if (fundo?.tagName.toLowerCase() !== 'rect') {
                    throw new Error('Fundo SVG ausente para o rótulo ' + el.textContent.trim());
                  }
                  const texto = getComputedStyle(el);
                  const estiloFundo = getComputedStyle(fundo);
                  const caixa = fundo.getBBox();
                  const caixaTexto = el.getBBox();
                  const tolerancia = 0.5;
                  return {
                    valor: el.textContent.trim(),
                    texto: texto.fill,
                    opacidadeTexto: Number(texto.fillOpacity) * Number(texto.opacity),
                    fundo: estiloFundo.fill,
                    opacidadeFundo: Number(estiloFundo.fillOpacity) * Number(estiloFundo.opacity),
                    cobertura: caixa.width > 0 && caixa.height > 0 &&
                      caixa.x <= caixaTexto.x + tolerancia &&
                      caixa.y <= caixaTexto.y + tolerancia &&
                      caixa.x + caixa.width >= caixaTexto.x + caixaTexto.width - tolerancia &&
                      caixa.y + caixa.height >= caixaTexto.y + caixaTexto.height - tolerancia,
                  };
                });
            })()`,
          );
          assert.equal(rotulos.length, 4, 'Quantidade de rótulos divergente');
          for (const rotulo of rotulos) {
            assert.equal(rotulo.texto, 'rgb(255, 255, 255)', JSON.stringify(rotulo));
            assert.equal(rotulo.fundo, 'rgb(32, 32, 36)', JSON.stringify(rotulo));
            assert.equal(rotulo.opacidadeTexto, 1, JSON.stringify(rotulo));
            assert.equal(rotulo.opacidadeFundo, 1, JSON.stringify(rotulo));
            assert.ok(rotulo.cobertura, 'Fundo não cobre o texto: ' + JSON.stringify(rotulo));
          }
          await salvarCaptura('dashboard-categorias-' + largura + '-' + tema + '.png');
          await avaliar(
            primeiro,
            "document.querySelector('app-top-categorias-apex').closest('dialog').querySelector('.cash-dialogo-fechar').click()",
          );
          await esperar(
            primeiro,
            "!document.querySelector('app-top-categorias-apex') && document.activeElement === " +
              ranking,
            'Ranking não devolveu o foco',
          );
          const filtroAnalise =
            "document.querySelector('app-dashboard-page app-botao-filtros button')";
          const dialogoAnalise =
            "document.querySelector('app-dashboard-page .cash-dialogo-lateral[open]')";
          await avaliar(primeiro, filtroAnalise + '.click()');
          await esperar(primeiro, '!!' + dialogoAnalise, 'Filtros da análise indisponíveis');
          await avaliar(
            primeiro,
            `(() => {
              const busca = ${dialogoAnalise}.querySelector('input[type=search]');
              busca.value = 'Mercado exemplo';
              busca.dispatchEvent(new Event('input', { bubbles: true }));
              [...${dialogoAnalise}.querySelectorAll('app-acoes-filtros button')].find(b => b.textContent.trim() === 'Aplicar filtros').click();
            })()`,
          );
          await esperar(
            primeiro,
            "!!document.querySelector('app-grafico-donut-apex .cash-donut-unica') && !document.querySelector('app-grafico-donut-apex .apexcharts-svg') && !document.querySelector('[data-analise-ranking]')",
            'Uma categoria não apresentou a distribuição compacta',
          );
          assert.ok(
            await avaliar(
              primeiro,
              "document.querySelector('.cash-donut-unica').innerText.includes('Alimentação') && document.querySelector('.cash-donut-unica').innerText.includes('285,70')",
            ),
            'Resumo compacto não preservou o valor da categoria',
          );
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const botao = document.querySelector('app-botao-filtros button');
                const nome = botao?.getAttribute('aria-label') ?? botao?.innerText;
                const texto = botao?.innerText.replace(/\\s+/g, ' ').trim();
                return !!texto && nome?.replace(/\\s+/g, ' ').includes(texto);
              })()`,
            ),
            'Nome acessível dos filtros não contém o rótulo e a contagem visíveis',
          );
          assert.ok(
            await avaliar(
              primeiro,
              `(() => {
                const grupo = document.querySelector('app-dashboard-page .cash-filtros-barra[role=group]');
                return grupo?.getAttribute('aria-label') === 'Filtros aplicados' &&
                  !!grupo.querySelector('app-filtro-chip');
              })()`,
            ),
            'Filtros aplicados devem formar um grupo acessível com seus controles',
          );
          await auditoria?.auditar(primeiro, 'dashboard/categoria-unica/' + largura + '/' + tema);
          await salvarCaptura('dashboard-categoria-unica-' + largura + '-' + tema + '.png');
          await avaliar(primeiro, filtroAnalise + '.click()');
          await esperar(primeiro, '!!' + dialogoAnalise, 'Filtros não reabriram');
          await avaliar(
            primeiro,
            `[...${dialogoAnalise}.querySelectorAll('app-acoes-filtros button')].find(b => b.textContent.trim() === 'Limpar').click(); [...${dialogoAnalise}.querySelectorAll('app-acoes-filtros button')].find(b => b.textContent.trim() === 'Aplicar filtros').click()`,
          );
          await esperar(
            primeiro,
            "!!document.querySelector('app-grafico-donut-apex .apexcharts-svg') && !document.querySelector('.cash-donut-unica')",
            'Distribuição completa não retornou ao limpar filtros',
          );
          await avaliar(primeiro, "document.querySelector('[data-dashboard-modo=lista]').click()");
          await esperar(
            primeiro,
            "!!document.querySelector('.cash-recentes') && !document.querySelector('.cash-dashboard-analise')",
            'Lista não reapareceu após a captura',
          );
        }
        if (rota === 'transacoes' && [320, 390, 1440].includes(largura)) {
          const capturar = async (nome, seletor) => {
            await esperar(
              primeiro,
              '!!document.querySelector(' + JSON.stringify(seletor) + ')',
              'Sobreposição não abriu: ' + nome,
            );
            await aguardar(300);
            if (largura === 390) {
              await auditoria?.auditar(primeiro, nome + '/390/' + tema);
            }
            await salvarCaptura(nome + '-' + largura + '-' + tema + '.png');
            await avaliar(
              primeiro,
              'document.querySelector(' +
                JSON.stringify(seletor) +
                ").dispatchEvent(new Event('cancel', { cancelable: true }))",
            );
            await esperar(
              primeiro,
              '!document.querySelector(' + JSON.stringify(seletor) + ')',
              'Sobreposição não fechou: ' + nome,
            );
          };
          await avaliar(
            primeiro,
            "document.querySelector('.cash-transacao-linha .cash-menu-gatilho').focus(); document.querySelector('.cash-transacao-linha .cash-menu-gatilho').click()",
          );
          await esperar(
            primeiro,
            "!!document.querySelector('.cash-transacao-linha .cash-menu-acoes:popover-open [data-acao=excluir]')",
            'Menu de transações não abriu',
          );
          await avaliar(
            primeiro,
            "document.querySelector('.cash-transacao-linha .cash-menu-acoes:popover-open [data-acao=excluir]').click()",
          );
          await capturar('confirmacao-exclusao', 'app-dialogo-confirmacao dialog[open]');
          const botaoFiltros = 'document.querySelector("app-botao-filtros button")';
          await avaliar(primeiro, botaoFiltros + '.focus(); ' + botaoFiltros + '.click()');
          await esperar(
            primeiro,
            "!!document.querySelector('.cash-dialogo-rodape app-acoes-filtros')",
            'Ações dos filtros ausentes no rodapé',
          );
          await aguardar(300);
          assert.ok(
            await avaliar(
              primeiro,
              "document.querySelector('.cash-dialogo-rodape button:last-child').getBoundingClientRect().bottom <= innerHeight",
            ),
            'Aplicar filtros ficou fora da tela',
          );
          const campoFiltro = "document.querySelector('.cash-dialogo-lateral input[type=search]')";
          const dentro = await avaliar(
            primeiro,
            `(() => {
              const campo = ${campoFiltro};
              campo.value = 'rascunho descartável';
              campo.dispatchEvent(new Event('input', { bubbles: true }));
              const r = campo.getBoundingClientRect();
              return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
            })()`,
          );
          for (const [type, x, y] of [
            ['mousePressed', dentro.x, dentro.y],
            ['mouseReleased', 4, 4],
          ]) {
            await primeiro('Input.dispatchMouseEvent', {
              type,
              x,
              y,
              button: 'left',
              clickCount: 1,
            });
          }
          assert.ok(
            await avaliar(primeiro, "!!document.querySelector('.cash-dialogo-lateral[open]')"),
            'Arraste para fora fechou os filtros',
          );
          if (largura <= 390) {
            await primeiro('Input.dispatchTouchEvent', {
              type: 'touchStart',
              touchPoints: [{ x: 4, y: 4 }],
            });
            await primeiro('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          } else {
            for (const type of ['mousePressed', 'mouseReleased']) {
              await primeiro('Input.dispatchMouseEvent', {
                type,
                x: 4,
                y: 4,
                button: 'left',
                clickCount: 1,
              });
            }
          }
          await esperar(
            primeiro,
            "!document.querySelector('.cash-dialogo-lateral[open]')",
            'Clique fora não fechou filtros',
          );
          await esperar(
            primeiro,
            'document.activeElement === ' + botaoFiltros,
            'Foco não voltou ao botão de filtros',
          );
          await avaliar(primeiro, botaoFiltros + '.click()');
          await esperar(primeiro, `${campoFiltro}?.value === ''`, 'Clique fora aplicou o rascunho');
          await esperar(
            primeiro,
            "!!document.querySelector('.cash-filtro-periodo app-input-data') && !document.querySelector('.cash-analise-transacoes > app-input-data')",
            'Período fora dos filtros de Transações',
          );
          await capturar('filtros-transacoes', '.cash-dialogo-lateral[open]');
          await avaliar(primeiro, 'document.querySelector("#abrir-transacao").click()');
          await esperar(
            primeiro,
            '!!document.querySelector("#formulario-transacao")',
            'Cadastro não abriu para captura',
          );
          await avaliar(
            primeiro,
            'document.querySelector("#formulario-transacao app-pagamento-select button").click()',
          );
          await capturar('seletor-pagamento', 'app-pagamento-select dialog[open]');
          await avaliar(
            primeiro,
            'document.querySelector("#formulario-transacao app-input-data button").click()',
          );
          await capturar(
            'calendario-transacao',
            '#formulario-transacao app-input-data dialog[open]',
          );
          await avaliar(
            primeiro,
            'document.querySelector("#formulario-transacao").closest("dialog").dispatchEvent(new Event("cancel", { cancelable: true }))',
          );
          await esperar(
            primeiro,
            '!document.querySelector("#formulario-transacao")',
            'Cadastro não fechou após captura',
          );
        }
        combinacoesDemonstracao++;
      }
    }
  }
  assert.equal(combinacoesDemonstracao, 144, 'Matriz de demonstração incompleta.');
  console.log('Matriz com dados fictícios: ' + combinacoesDemonstracao + ' combinações aprovadas.');
  // Interações premium no banco fictício, depois das capturas canônicas.
  await primeiro('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await navegar('Dashboard');
  await esperar(
    primeiro,
    "!!document.querySelector('[data-indicador=despesas]')",
    'Indicador premium ausente',
  );
  const periodoAplicado = "document.querySelector('.cash-periodo-aplicado')?.textContent.trim()";
  const periodoInicial = await avaliar(primeiro, periodoAplicado);
  const abrirFiltrosInicio =
    "document.querySelector('app-dashboard-page app-botao-filtros button').click()";
  const selecionarHistorico =
    "document.querySelector('.cash-filtro-periodo app-modo-periodo button:last-child').click()";
  assert.ok(periodoInicial && periodoInicial !== 'Todo o histórico');
  assert.equal(
    await avaliar(primeiro, "!!document.querySelector('app-dashboard-page app-modo-periodo')"),
    false,
  );
  await avaliar(primeiro, abrirFiltrosInicio);
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-filtro-periodo app-modo-periodo')",
    'Período ausente nos filtros',
  );
  await avaliar(primeiro, selecionarHistorico);
  assert.equal(
    await avaliar(primeiro, periodoAplicado),
    periodoInicial,
    'Período mudou antes de aplicar',
  );
  await avaliar(
    primeiro,
    "document.querySelector('.cash-dialogo-lateral').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    primeiro,
    "!document.querySelector('.cash-dialogo-lateral[open]')",
    'Filtro não fechou ao cancelar o período',
  );
  await avaliar(primeiro, abrirFiltrosInicio);
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-filtro-periodo app-input-data')",
    'Período cancelado reapareceu ao abrir os filtros',
  );
  await avaliar(primeiro, selecionarHistorico);
  await avaliar(
    primeiro,
    "document.querySelector('.cash-dialogo-rodape .cash-acao-principal').click()",
  );
  await esperar(
    primeiro,
    periodoAplicado + " === 'Todo o histórico'",
    'Histórico não foi aplicado',
  );
  await avaliar(primeiro, abrirFiltrosInicio);
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-dialogo-rodape .cash-acao-secundaria')",
    'Limpar filtros indisponível',
  );
  await avaliar(
    primeiro,
    "document.querySelector('.cash-dialogo-rodape .cash-acao-secundaria').click()",
  );
  await avaliar(
    primeiro,
    "document.querySelector('.cash-dialogo-rodape .cash-acao-principal').click()",
  );
  await esperar(
    primeiro,
    periodoAplicado + ' === ' + JSON.stringify(periodoInicial),
    'Limpar não restaurou o mês atual',
  );
  await avaliar(primeiro, "document.querySelector('[data-dashboard-modo=analise]').click()");
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-dashboard-analise .cash-dashboard-graficos')",
    'Gráficos indisponíveis antes do teste de privacidade',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('app-dashboard-page button')).find(b => b.getAttribute('aria-label') === 'Ocultar valores').click()",
  );
  await esperar(
    primeiro,
    "!document.querySelector('[data-indicador=despesas]') && !document.querySelector('app-objetivo-economia-card') && !document.querySelector('app-dashboard-page .cash-dashboard-graficos')",
    'Privacidade visual não ocultou resumo, objetivo ou gráficos',
  );
  for (const [rotulo, pagina, seletor] of [
    ['Transações', 'app-transacoes-page', '.cash-lista'],
    ['Fixos', 'app-fixos-page', 'app-botao'],
    ['Carteira', 'app-carteira-page', '.cash-cartao-premium'],
    ['Planejamento', 'app-planejamento-page', 'progress'],
  ]) {
    await navegar(rotulo);
    await esperar(
      primeiro,
      `!!document.querySelector('[data-valores-ocultos]') && !!document.querySelector('${pagina} h1')`,
      'Privacidade global ausente em ' + rotulo,
    );
    assert.equal(
      await avaliar(primeiro, `document.querySelector('${pagina} ${seletor}') === null`),
      true,
    );
  }
  await recarregar(primeiro);
  await esperar(
    primeiro,
    "!!document.querySelector('[data-valores-ocultos]') && !document.querySelector('app-planejamento-page progress')",
    'Privacidade não persistiu após recarga',
  );
  await avaliar(primeiro, "document.querySelector('.cash-notificacoes-abrir').click()");
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-central[open] [data-notificacoes-ocultas]') && !document.querySelector('.cash-central .cash-central-item:not([data-notificacao-backup])')",
    'Detalhes financeiros de notificações expostos',
  );
  await avaliar(
    primeiro,
    "document.querySelector('.cash-central .cash-busca-cabecalho button').click()",
  );
  await navegar('Dashboard');
  const mostrarValores =
    'document.querySelector(\'app-dashboard-page button[aria-label="Mostrar valores"]\')';
  await esperar(
    primeiro,
    '!!' + mostrarValores,
    'Controle de privacidade indisponível no Dashboard',
  );
  assert.equal(
    await avaliar(
      primeiro,
      "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'N', shiftKey: true, bubbles: true, cancelable: true }))",
    ),
    true,
  );
  await avaliar(primeiro, mostrarValores + '.click()');
  await esperar(
    primeiro,
    "!!document.querySelector('[data-indicador=despesas]')",
    'Resumo não reapareceu',
  );
  assert.equal(
    await avaliar(primeiro, "!!document.querySelector('app-novo-gasto-modal dialog[open]')"),
    false,
    'Atalho abriu formulário ao revelar valores',
  );
  await avaliar(primeiro, "document.querySelector('app-dashboard-page .cash-resumo-link').click()");
  await esperar(
    primeiro,
    "new URLSearchParams(location.search).get('tipo') === 'despesa' && !!document.querySelector('app-transacoes-page .cash-lista')",
    'Navegação filtrada do Dashboard falhou',
  );
  assert.ok(
    await avaliar(
      primeiro,
      "document.querySelector('.cash-historico-modos button[aria-pressed=true]')?.checkVisibility() && document.querySelector('.cash-historico-acoes .cash-acao-secundaria')?.checkVisibility()",
    ),
    'Modo e exportação devem estar visíveis sem abrir opções',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('app-transacoes-page button')).find(b => b.textContent.trim() === 'Combinado').click()",
  );
  await selecionarAnalise(primeiro, 'gastos', 'categoria');
  await esperar(
    primeiro,
    "!!Array.from(document.querySelectorAll('app-transacoes-page button[aria-pressed]')).find(b => b.textContent.includes('Alimentação'))",
    'Barra de categoria ausente',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('app-transacoes-page button[aria-pressed]')).find(b => b.textContent.includes('Alimentação')).click()",
  );
  await esperar(
    primeiro,
    "document.querySelectorAll('app-transacoes-page .cash-lista-item').length === 1 && document.querySelector('app-transacoes-page .cash-lista-item').innerText.includes('Mercado exemplo')",
    'Filtro gráfico não atualizou lista',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('app-transacoes-page button[aria-pressed]')).find(b => b.textContent.includes('Alimentação')).click()",
  );
  await esperar(
    primeiro,
    "document.querySelectorAll('app-transacoes-page .cash-lista-item').length === 4",
    'Remoção da categoria não preservou filtro de despesas',
  );
  await selecionarAnalise(primeiro, 'geral', 'data');
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('app-transacoes-page button')).find(b => b.textContent.trim() === 'Semanal').click()",
  );
  await esperar(
    primeiro,
    "!!Array.from(document.querySelectorAll('app-transacoes-page button[aria-pressed]')).find(b => b.textContent.includes('Semana de'))",
    'Agrupamento semanal ausente',
  );
  await avaliar(
    primeiro,
    "[...document.querySelectorAll('app-transacoes-page button[aria-pressed]')].find(b => b.textContent.includes('Semana de')).click()",
  );
  await esperar(
    primeiro,
    "document.querySelector('app-transacoes-page').innerText.includes('Remover recorte:')",
    'Recorte temporal não foi aplicado',
  );
  await avaliar(
    primeiro,
    'document.querySelector("app-transacoes-page app-botao-filtros button").click()',
  );
  await esperar(
    primeiro,
    '!!document.querySelector("app-transacoes-page .cash-dialogo-lateral[open]")',
    'Filtros não abriram para limpar recorte',
  );
  await avaliar(
    primeiro,
    "[...document.querySelectorAll('app-acoes-filtros button')].find(b => b.textContent.trim() === 'Limpar').click()",
  );
  await avaliar(
    primeiro,
    "[...document.querySelectorAll('app-acoes-filtros button')].find(b => b.textContent.trim() === 'Aplicar filtros').click()",
  );
  await esperar(
    primeiro,
    "!document.querySelector('app-transacoes-page').innerText.includes('Remover recorte:') && document.querySelectorAll('app-transacoes-page .cash-lista-item').length === 5",
    'Limpar filtros não removeu o recorte temporal',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('app-transacoes-page button')).find(b => b.textContent.trim() === 'Gráficos').click()",
  );
  await recarregar(primeiro);
  await esperar(
    primeiro,
    "Array.from(document.querySelectorAll('app-transacoes-page button[aria-pressed=true]')).some(b => b.textContent.trim() === 'Gráficos') && !document.querySelector('app-transacoes-page .cash-lista')",
    'Preferência de gráficos perdida após reload',
  );
  await navegar('Carteira');
  await esperar(
    primeiro,
    "!!document.querySelector('app-carteira-page .cash-cartao-premium')",
    'Cartão visual ausente',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('app-carteira-page .cash-carteira-selecao button')).find(b => b.textContent.includes('Cartão viagens')).click()",
  );
  await esperar(
    primeiro,
    "document.querySelector('app-carteira-page .cash-cartao-premium:not(.cash-cartao-saindo)')?.innerText.includes('Cartão viagens') && document.querySelector('app-carteira-page .cash-carteira-atividade').innerText.includes('Transporte exemplo')",
    'Seleção do cartão não atualizou atividade',
  );
  await esperar(
    primeiro,
    "!document.querySelector('.cash-cartao-saindo, .cash-cartao-entrando')",
    'Transição do cartão não encerrou',
  );
  assert.ok(
    await avaliar(
      primeiro,
      "(() => { const palco = document.querySelector('.cash-carteira-palco').getBoundingClientRect(); const cartao = document.querySelector('.cash-cartao-premium').getBoundingClientRect(); const atividade = document.querySelector('.cash-carteira-atividade').getBoundingClientRect(); return Math.abs((palco.left + palco.right) - (cartao.left + cartao.right)) <= 2 && atividade.top >= palco.bottom; })()",
    ),
    'Cartão deve estar centralizado e atividade abaixo',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('app-carteira-page a')).find(a => a.textContent.trim() === 'Ver todas as transações').click()",
  );
  await esperar(
    primeiro,
    "new URLSearchParams(location.search).get('pagamento') === 'demo-cartao-2' && !!document.querySelector('app-transacoes-page')",
    'Carteira não navegou com filtro de pagamento',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('app-transacoes-page button')).find(b => b.textContent.trim() === 'Lista').click()",
  );
  await esperar(
    primeiro,
    "document.querySelectorAll('app-transacoes-page .cash-lista-item').length === 1 && document.querySelector('app-transacoes-page .cash-lista-item').innerText.includes('Transporte exemplo')",
    'Histórico da carteira contém registros indevidos',
  );
  // O formulário recolhível não perde rascunho e aceita ativação pelo teclado.
  await esperar(
    primeiro,
    "!!document.querySelector('#abrir-transacao')",
    'Ação de cadastro ausente',
  );
  await esperar(
    primeiro,
    "!document.querySelector('#formulario-transacao')",
    'Formulário deveria iniciar recolhido',
  );
  await primeiro('Page.bringToFront');
  await avaliar(primeiro, "document.querySelector('#abrir-transacao').focus()");
  await esperar(
    primeiro,
    "document.activeElement === document.querySelector('#abrir-transacao')",
    'Ação de cadastro não recebeu foco',
  );
  await primeiro('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    text: '\r',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
  await primeiro('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
  });
  await esperar(
    primeiro,
    "!!document.querySelector('#formulario-transacao')",
    'Teclado não abriu formulário',
  );
  await avaliar(
    primeiro,
    "(() => { const campo = document.querySelector('#descricao-transacao'); campo.value = 'Rascunho de acessibilidade'; campo.dispatchEvent(new Event('input', { bubbles: true })); campo.closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true })); })()",
  );
  await esperar(
    primeiro,
    "!document.querySelector('#formulario-transacao')",
    'Formulário não recolheu',
  );
  await avaliar(primeiro, "document.querySelector('#abrir-transacao').click()");
  await esperar(
    primeiro,
    "!!document.querySelector('#formulario-transacao') && document.querySelector('#descricao-transacao').value === 'Rascunho de acessibilidade'",
    'Rascunho perdido ao recolher',
  );
  await avaliar(
    primeiro,
    "document.querySelector('#formulario-transacao').closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    primeiro,
    "!document.querySelector('#formulario-transacao')",
    'Modal não fechou antes de navegar',
  );
  await navegar('Carteira');
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-carteira-selecao button')",
    'Controles dos cartões ausentes',
  );
  assert.equal(
    await avaliar(
      primeiro,
      "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))",
    ),
    false,
    'Rascunho fora da rota precisa proteger a saída',
  );
  await navegar('Transações');
  await esperar(
    primeiro,
    "document.querySelector('#abrir-transacao')?.textContent.includes('Continuar rascunho')",
    'Navegação descartou o rascunho de transação',
  );
  await avaliar(primeiro, "document.querySelector('#abrir-transacao').click()");
  await esperar(
    primeiro,
    "document.querySelector('#descricao-transacao')?.value === 'Rascunho de acessibilidade'",
    'Retorno não recuperou a descrição do rascunho',
  );
  await avaliar(
    primeiro,
    "document.querySelector('#formulario-transacao').closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    primeiro,
    "!document.querySelector('#formulario-transacao')",
    'Modal não fechou após recuperar o rascunho',
  );
  await avaliar(primeiro, "document.querySelector('#abrir-transacao').click()");
  await esperar(
    primeiro,
    "!!document.querySelector('#formulario-transacao')",
    'Rascunho indisponível para descarte',
  );
  await avaliar(
    primeiro,
    "[...document.querySelectorAll('#formulario-transacao button')].find(b => b.textContent.trim() === 'Descartar').click()",
  );
  await esperar(
    primeiro,
    "!!document.querySelector('app-dialogo-confirmacao dialog[open]')",
    'Descarte não confirmou',
  );
  await avaliar(
    primeiro,
    "document.querySelector('app-dialogo-confirmacao dialog[open] app-botao button').click()",
  );
  await esperar(
    primeiro,
    "!document.querySelector('#formulario-transacao')",
    'Rascunho não descartado',
  );
  await navegar('Carteira');
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-carteira-selecao button')",
    'Controles dos cartões ausentes após sair de Transações',
  );
  await avaliar(
    primeiro,
    "document.querySelector('.cash-carteira-selecao button').click(); document.querySelector('.cash-carteira-selecao button').focus()",
  );
  await esperar(
    primeiro,
    "document.activeElement === document.querySelector('.cash-carteira-selecao button')",
    'Primeiro cartão não recebeu foco',
  );
  await primeiro('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key: 'ArrowRight',
    code: 'ArrowRight',
    windowsVirtualKeyCode: 39,
  });
  await primeiro('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'ArrowRight',
    code: 'ArrowRight',
    windowsVirtualKeyCode: 39,
  });
  await esperar(
    primeiro,
    "document.querySelectorAll('.cash-carteira-selecao button')[1].getAttribute('aria-pressed') === 'true' && document.activeElement === document.querySelectorAll('.cash-carteira-selecao button')[1]",
    'Seta não atualizou seleção e foco',
  );
  await primeiro('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await esperar(
    primeiro,
    "matchMedia('(prefers-reduced-motion: reduce)').matches && getComputedStyle(document.querySelector('.cash-cartao-premium')).animationName === 'none'",
    'Movimento reduzido não respeitado na carteira',
  );
  await navegar('Dashboard');
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-valor-atualizado')",
    'Indicador animado ausente',
  );
  assert.equal(
    await avaliar(
      primeiro,
      "getComputedStyle(document.querySelector('.cash-valor-atualizado')).animationName",
    ),
    'none',
    'Movimento reduzido não respeitado no Dashboard',
  );
  async function abrirAparenciaMovimento() {
    await navegar('Configurações');
    const seletor = 'a[href$="#aparencia"]';
    await esperar(
      primeiro,
      `!!document.querySelector(${JSON.stringify(seletor)})`,
      'Aparência indisponível',
    );
    await avaliar(primeiro, `document.querySelector(${JSON.stringify(seletor)}).click()`);
    await esperar(
      primeiro,
      "document.querySelector('#aparencia')?.checkVisibility()",
      'Aparência não abriu',
    );
  }
  async function escolherMovimento(preferencia, efetivo) {
    await avaliar(primeiro, `document.querySelector('#movimento-${preferencia}').click()`);
    await esperar(
      primeiro,
      `document.querySelector('#movimento-${preferencia}')?.checked && document.documentElement.dataset.movimento === '${efetivo}'`,
      'Preferência de movimento não aplicada: ' + preferencia,
    );
  }
  await abrirAparenciaMovimento();
  assert.equal(
    await avaliar(
      primeiro,
      "document.querySelector('#movimento-sistema').checked && document.documentElement.dataset.movimento === 'reduzido'",
    ),
    true,
    'Padrão não segue o sistema',
  );
  await escolherMovimento('completas', 'completo');
  await navegar('Dashboard');
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-valor-atualizado') && getComputedStyle(document.querySelector('.cash-valor-atualizado')).animationName !== 'none'",
    'Escolha explícita não ativou animação CSS',
  );
  await abrirAparenciaMovimento();
  await recarregar(primeiro);
  await esperar(
    primeiro,
    "document.querySelector('#movimento-completas')?.checked && document.documentElement.dataset.movimento === 'completo'",
    'Preferência completa não persistiu',
  );
  await primeiro('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });
  await escolherMovimento('reduzidas', 'reduzido');
  await navegar('Dashboard');
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-valor-atualizado') && getComputedStyle(document.querySelector('.cash-valor-atualizado')).animationName === 'none'",
    'Escolha reduzida não desativou animação CSS',
  );
  await abrirAparenciaMovimento();
  await recarregar(primeiro);
  await esperar(
    primeiro,
    "document.querySelector('#movimento-reduzidas')?.checked && document.documentElement.dataset.movimento === 'reduzido'",
    'Preferência reduzida não persistiu',
  );
  await escolherMovimento('sistema', 'completo');
  await primeiro('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await esperar(
    primeiro,
    "document.documentElement.dataset.movimento === 'reduzido'",
    'Mudança do sistema não foi aplicada em tempo real',
  );
  await primeiro('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });
  await esperar(
    primeiro,
    "document.documentElement.dataset.movimento === 'completo'",
    'Retorno do sistema não foi aplicado',
  );
  console.log(
    'Acessibilidade premium: teclado, foco, rascunho e três preferências de movimento confirmados.',
  );
  await navegar('Carteira');
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-carteira-selecao button')",
    'Cartões indisponíveis para arquivamento',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('.cash-carteira-selecao button')).find(b => b.textContent.includes('Cartão viagens')).click()",
  );
  await esperar(
    primeiro,
    "document.querySelector('.cash-cartao-premium:not(.cash-cartao-saindo)')?.innerText.includes('Cartão viagens')",
    'Cartão alvo não selecionado',
  );
  const acaoCartao = (texto) =>
    "Array.from(document.querySelectorAll('.cash-carteira-acoes button')).find(b => b.textContent.trim() === " +
    JSON.stringify(texto) +
    ').click()';
  const confirmarCartao = async (texto) => {
    await avaliar(primeiro, acaoCartao(texto));
    await esperar(
      primeiro,
      "!!document.querySelector('app-dialogo-confirmacao dialog[open]')",
      'Confirmação de cartão não abriu',
    );
    await avaliar(
      primeiro,
      "document.querySelector('app-dialogo-confirmacao dialog[open] app-botao button').click()",
    );
    await esperar(
      primeiro,
      "!document.querySelector('app-dialogo-confirmacao dialog[open]')",
      'Confirmação de cartão não fechou',
    );
  };
  await confirmarCartao('Arquivar');
  await esperar(
    primeiro,
    "document.querySelector('.cash-cartao-premium:not(.cash-cartao-saindo)')?.innerText.includes('Arquivado') && document.querySelector('.cash-carteira-atividade').innerText.includes('Transporte exemplo')",
    'Arquivamento perdeu histórico',
  );
  await recarregar(primeiro);
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-carteira-selecao button')",
    'Carteira não reabriu',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('.cash-carteira-selecao button')).find(b => b.textContent.includes('Cartão viagens')).click()",
  );
  await esperar(
    primeiro,
    "document.querySelector('.cash-cartao-premium:not(.cash-cartao-saindo)')?.innerText.includes('Arquivado')",
    'Arquivamento não persistiu',
  );
  await navegar('Transações');
  await esperar(primeiro, "!!document.querySelector('#abrir-transacao')", 'Cadastro indisponível');
  await avaliar(primeiro, "document.querySelector('#abrir-transacao').click()");
  await esperar(
    primeiro,
    "!!document.querySelector('#formulario-transacao app-pagamento-select button')",
    'Seletor indisponível',
  );
  await avaliar(
    primeiro,
    "document.querySelector('#formulario-transacao app-pagamento-select button').click()",
  );
  await esperar(
    primeiro,
    "!!document.querySelector('app-pagamento-select dialog[open] button[data-valor=demo-cartao-1]')",
    'Cartão ativo não disponível',
  );
  assert.equal(
    await avaliar(
      primeiro,
      "!!document.querySelector('app-pagamento-select dialog[open] button[data-valor=demo-cartao-2]')",
    ),
    false,
    'Cartão arquivado oferecido para nova transação',
  );
  await avaliar(
    primeiro,
    "document.querySelector('app-pagamento-select dialog[open]').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    primeiro,
    "!document.querySelector('app-pagamento-select dialog[open]')",
    'Seletor não fechou',
  );
  await avaliar(
    primeiro,
    "document.querySelector('#formulario-transacao').closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))",
  );
  await esperar(
    primeiro,
    "!document.querySelector('#formulario-transacao')",
    'Cadastro não fechou',
  );
  await navegar('Carteira');
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-carteira-selecao button')",
    'Carteira indisponível para reativar',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelectorAll('.cash-carteira-selecao button')).find(b => b.textContent.includes('Cartão viagens')).click()",
  );
  await esperar(
    primeiro,
    "Array.from(document.querySelectorAll('.cash-carteira-acoes button')).some(b => b.textContent.trim() === 'Reativar')",
    'Reativação indisponível',
  );
  await confirmarCartao('Reativar');
  await esperar(
    primeiro,
    "Array.from(document.querySelectorAll('.cash-carteira-acoes button')).some(b => b.textContent.trim() === 'Arquivar') && document.querySelector('.cash-carteira-atividade').innerText.includes('Transporte exemplo')",
    'Reativação perdeu histórico',
  );
  console.log('Arquivamento, persistência, exclusão das novas opções e reativação confirmados.');
  await navegar('Fixos');
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-fixo-linha')",
    'Gastos fixos indisponíveis para teste de competência',
  );
  await avaliar(primeiro, "document.querySelector('app-botao-filtros button').click()");
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-filtro-periodo app-input-data')",
    'Filtro de competência indisponível',
  );
  await avaliar(
    primeiro,
    'document.querySelector(\'.cash-filtro-periodo button[aria-label="Mês anterior"]\').click()',
  );
  await avaliar(
    primeiro,
    "document.querySelector('.cash-dialogo-rodape .cash-acao-principal').click()",
  );
  const localizarMoradia =
    "Array.from(document.querySelectorAll('.cash-fixo-linha')).find(linha => linha.innerText.includes('Moradia exemplo'))";
  await esperar(
    primeiro,
    localizarMoradia + "?.innerText.includes('Registrar pagamento')",
    'Parcela anterior não disponível',
  );
  await avaliar(
    primeiro,
    'Array.from((' +
      localizarMoradia +
      ").querySelectorAll('button')).find(b => b.textContent.trim() === 'Registrar pagamento').click()",
  );
  await esperar(
    primeiro,
    "!!document.querySelector('#data-pagamento-fixo-campo')",
    'Diálogo de pagamento não abriu',
  );
  const competenciaAnterior = await avaliar(
    primeiro,
    "(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); })()",
  );
  assert.ok(
    await avaliar(
      primeiro,
      "document.querySelector('#data-pagamento-fixo-campo').closest('dialog').innerText.includes(" +
        JSON.stringify(competenciaAnterior) +
        ')',
    ),
    'Competência da parcela incorreta',
  );
  await avaliar(
    primeiro,
    "Array.from(document.querySelector('#data-pagamento-fixo-campo').closest('dialog').querySelectorAll('button')).find(b => b.textContent.trim() === 'Confirmar pagamento').click()",
  );
  await esperar(
    primeiro,
    "!document.querySelector('#data-pagamento-fixo-campo') && " +
      localizarMoradia +
      "?.innerText.includes('Pagamento registrado')",
    'Pagamento não quitou a competência selecionada',
  );
  await navegar('Transações');
  await esperar(
    primeiro,
    "Array.from(document.querySelectorAll('.cash-transacao-linha')).some(linha => linha.innerText.includes('Moradia exemplo') && linha.innerText.includes(" +
      JSON.stringify(competenciaAnterior) +
      '))',
    'Histórico não exibiu competência anterior na data efetiva',
  );
  console.log(
    'Pagamento de competência anterior registrado na data efetiva e exibido no histórico.',
  );
  await navegar('Fixos');
  await esperar(
    primeiro,
    localizarMoradia + "?.innerText.includes('Registrar pagamento')",
    'Competência atual indisponível para reajuste',
  );
  const gatilhoAcoesFixo = localizarMoradia + ".querySelector('.cash-menu-gatilho')";
  const menuFixo = localizarMoradia + ".querySelector('.cash-menu-acoes')";
  await avaliar(primeiro, gatilhoAcoesFixo + '.focus()');
  const alturaFixo = await avaliar(primeiro, localizarMoradia + '.getBoundingClientRect().height');
  await avaliar(primeiro, gatilhoAcoesFixo + '.click()');
  await esperar(
    primeiro,
    menuFixo +
      "?.matches(':popover-open') && " +
      gatilhoAcoesFixo +
      ".getAttribute('aria-expanded') === 'true' && document.activeElement === " +
      menuFixo +
      ".querySelector('button[data-acao=editar]')",
    'Menu contextual não abriu ou não recebeu foco',
  );
  assert.equal(
    await avaliar(primeiro, localizarMoradia + '.getBoundingClientRect().height'),
    alturaFixo,
    'Menu alterou altura da linha',
  );
  assert.ok(
    await avaliar(
      primeiro,
      `(() => {
      const caixa = ${menuFixo}.getBoundingClientRect();
      return caixa.left >= 0 && caixa.right <= innerWidth + 1 && caixa.top >= 0 && caixa.bottom <= innerHeight + 1;
    })()`,
    ),
    'Menu contextual fora da tela',
  );
  await auditoria?.auditar(primeiro, 'fixos/menu-acoes');
  await salvarCaptura('fixos-menu-acoes.png');
  await primeiro('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  });
  await primeiro('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
  });
  await esperar(
    primeiro,
    '!' + menuFixo + ".matches(':popover-open') && document.activeElement === " + gatilhoAcoesFixo,
    'Escape não fechou menu ou restaurou foco',
  );
  await avaliar(primeiro, gatilhoAcoesFixo + '.click()');
  await esperar(primeiro, menuFixo + ".matches(':popover-open')", 'Menu não reabriu');
  if (await avaliar(primeiro, '!!' + menuFixo + ".querySelector('button[data-acao=excluir]')")) {
    await avaliar(primeiro, menuFixo + ".querySelector('button[data-acao=excluir]').click()");
    await esperar(
      primeiro,
      "!!document.querySelector('app-dialogo-confirmacao dialog[open]')",
      'Exclusão não exigiu confirmação',
    );
    await avaliar(
      primeiro,
      "document.querySelector('app-dialogo-confirmacao dialog[open]').dispatchEvent(new Event('cancel', { cancelable: true }))",
    );
    await esperar(
      primeiro,
      "!document.querySelector('app-dialogo-confirmacao dialog[open]') && document.activeElement === " +
        gatilhoAcoesFixo,
      'Cancelar exclusão não restaurou foco',
    );
    await avaliar(primeiro, gatilhoAcoesFixo + '.click()');
    await esperar(
      primeiro,
      menuFixo + ".matches(':popover-open')",
      'Menu não reabriu após cancelar exclusão',
    );
  }
  await avaliar(primeiro, menuFixo + ".querySelector('button[data-acao=editar]').click()");
  await esperar(
    primeiro,
    "!!document.querySelector('#formulario-fixo app-input-moeda input')",
    'Edição de recorrência indisponível',
  );
  await avaliar(
    primeiro,
    "(() => { const moeda = document.querySelector('#formulario-fixo app-input-moeda input'); moeda.value = '160000'; moeda.dispatchEvent(new Event('input', { bubbles: true })); })()",
  );
  await avaliar(primeiro, "document.querySelector('#formulario-fixo button[type=submit]').click()");
  await esperar(
    primeiro,
    "!document.querySelector('#formulario-fixo') && " +
      localizarMoradia +
      "?.innerText.includes('1.600,00')",
    'Reajuste não aplicado na competência atual',
  );
  await esperar(
    primeiro,
    "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))",
    'Reajuste salvo deixou proteção de saída ativa',
  );
  await avaliar(primeiro, "document.querySelector('app-botao-filtros button').click()");
  await esperar(
    primeiro,
    "!!document.querySelector('.cash-filtro-periodo app-input-data')",
    'Filtro de competência indisponível após reajuste',
  );
  await avaliar(
    primeiro,
    'document.querySelector(\'.cash-filtro-periodo button[aria-label="Mês anterior"]\').click()',
  );
  await avaliar(
    primeiro,
    "document.querySelector('.cash-dialogo-rodape .cash-acao-principal').click()",
  );
  await esperar(
    primeiro,
    '(() => { const linha = ' +
      localizarMoradia +
      "; return linha?.innerText.includes('1.450,00') && linha.innerText.includes('Condições anteriores') && linha.innerText.includes('Pagamento registrado'); })()",
    'Reajuste alterou condições ou pagamento anteriores',
  );
  assert.equal(
    await avaliar(primeiro, '!!' + menuFixo + ".querySelector('button[data-acao=excluir]')"),
    false,
    'Exclusão oferecida a recorrência com versões',
  );
  console.log(
    'Menu de ações, cancelamento, reajuste e histórico da competência anterior confirmados.',
  );

  // Conferir os três formulários sem gravar dados financeiros nem simular sucesso.
  for (const [rota, acao, modal, campo] of [
    ['Fixos', 'Novo fixo', '#formulario-fixo', 'input[formControlName=descricao]'],
    ['Carteira', 'Adicionar cartão', '#formulario-cartao', '#nome-cartao'],
    [
      'Dashboard',
      'Novo gasto',
      'app-novo-gasto-modal dialog[open]',
      'input[formControlName=descricao]',
    ],
  ]) {
    await navegar(rota);
    const seletor = JSON.stringify(modal);
    const abrir = `[...document.querySelectorAll('main button')].find(b => b.textContent.trim() === ${JSON.stringify(acao)})`;
    await esperar(primeiro, '!!(' + abrir + ')', 'Ação de cadastro indisponível: ' + rota);
    await avaliar(primeiro, '(' + abrir + ').click()');
    await esperar(
      primeiro,
      '!!document.querySelector(' + seletor + ')',
      'Formulário não abriu: ' + rota,
    );
    await aguardarLayoutEstavel(primeiro, rota + '/formulario');
    await auditoria?.auditar(primeiro, rota + '/formulario');
    if (rota === 'Fixos') {
      // Conferir o alvo inconclusivo do Axe com o texto efetivamente visível.
      await avaliar(
        primeiro,
        "document.querySelector('#fixos-pagamento-formulario > span').scrollIntoView({ block: 'center', behavior: 'instant' })",
      );
      await aguardarLayoutEstavel(primeiro, 'Fixos/contraste do pagamento');
      const estilo = await avaliar(
        primeiro,
        `(() => {
          const texto = document.querySelector('#fixos-pagamento-formulario > span');
          const botao = texto.parentElement;
          const caixa = texto.getBoundingClientRect();
          const alvo = document.elementFromPoint(caixa.x + caixa.width / 2, caixa.y + caixa.height / 2);
          let opaco = true;
          for (let no = texto; no; no = no.parentElement) {
            opaco &&= Number(getComputedStyle(no).opacity) === 1;
          }
          return {
            tema: document.documentElement.dataset.tema,
            texto: getComputedStyle(texto).color,
            fundo: getComputedStyle(botao).backgroundColor,
            imagem: getComputedStyle(botao).backgroundImage,
            opaco,
            visivel: caixa.width > 0 && caixa.height > 0 && botao.contains(alvo),
          };
        })()`,
      );
      assert.ok(estilo.visivel && estilo.opaco, 'Pagamento de Fixos encoberto ou translúcido');
      assert.equal(estilo.imagem, 'none', 'Fundo de pagamento não uniforme');
      const luminancia = (cor) => {
        assert.match(cor, /^rgb\(\d+, \d+, \d+\)$/);
        const canais = cor.match(/\d+/g).map((canal) => {
          const v = Number(canal) / 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
      };
      const valores = [luminancia(estilo.texto), luminancia(estilo.fundo)].sort((a, b) => b - a);
      const contraste = (valores[0] + 0.05) / (valores[1] + 0.05);
      assert.ok(contraste >= 4.5, 'Contraste do pagamento de Fixos: ' + contraste);
      console.log('Contraste do pagamento de Fixos (' + estilo.tema + '): ' + contraste.toFixed(2));
    }
    const dialogoCadastro = `document.querySelector(${seletor}).closest('dialog')`;
    await clicarFundoDialogo(primeiro, dialogoCadastro);
    await esperar(
      primeiro,
      '!document.querySelector(' + seletor + ')',
      'Clique fora não fechou formulário sem alterações: ' + rota,
    );
    await avaliar(primeiro, '(' + abrir + ').click()');
    await esperar(
      primeiro,
      '!!document.querySelector(' + seletor + ')',
      'Formulário não reabriu: ' + rota,
    );
    const valorRascunho = 'Rascunho fictício';
    await preencherRascunho(primeiro, modal, campo, valorRascunho);
    assert.equal(
      await avaliar(
        primeiro,
        "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))",
      ),
      false,
      'Rascunho sem proteção: ' + rota,
    );
    const confirmacao = 'app-dialogo-confirmacao dialog[open]';
    await navegar('Configurações');
    await esperar(
      primeiro,
      '!!document.querySelector(' + JSON.stringify(confirmacao) + ')',
      'Navegação sem confirmação: ' + rota,
    );
    await avaliar(
      primeiro,
      "document.querySelector('" +
        confirmacao +
        "').dispatchEvent(new Event('cancel', { cancelable: true }))",
    );
    await esperar(
      primeiro,
      () => rascunhoPreservado(primeiro, modal, campo, valorRascunho, confirmacao),
      'Navegação cancelada perdeu o rascunho: ' + rota,
    );
    const fechar = `document.querySelector(${seletor}).closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))`;
    await clicarFundoDialogo(primeiro, dialogoCadastro);
    await esperar(
      primeiro,
      '!!document.querySelector(' + JSON.stringify(confirmacao) + ')',
      'Clique fora descartaria rascunho sem confirmação: ' + rota,
    );
    await clicarFundoDialogo(primeiro, `document.querySelector('${confirmacao}')`);
    await esperar(
      primeiro,
      () => rascunhoPreservado(primeiro, modal, campo, valorRascunho, confirmacao),
      'Rascunho perdido ao cancelar: ' + rota,
    );
    assert.equal(
      await avaliar(
        primeiro,
        "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))",
      ),
      false,
      'Cancelar descarte liberou proteção: ' + rota,
    );
    await avaliar(primeiro, fechar);
    await esperar(
      primeiro,
      '!!document.querySelector(' + JSON.stringify(confirmacao) + ')',
      'Confirmação não reabriu: ' + rota,
    );
    await avaliar(primeiro, `document.querySelector('${confirmacao} app-botao button').click()`);
    await esperar(
      primeiro,
      '!document.querySelector(' + seletor + ')',
      'Descarte não concluído: ' + rota,
    );
    assert.equal(
      await avaliar(
        primeiro,
        "window.dispatchEvent(new Event('beforeunload', { cancelable: true }))",
      ),
      true,
      'Descarte não liberou saída: ' + rota,
    );
  }
  console.log('Proteção de rascunhos e descarte explícito: Fixos, Carteira e novo gasto.');
  await primeiro('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await abrirAparenciaMovimento();
  await escolherMovimento('completas', 'completo');
  await navegar('Dashboard');
  await recarregar(primeiro);
  const lembrete = 'aside[aria-label="Proteção dos dados"]';
  await esperar(
    primeiro,
    '!!document.querySelector(' + JSON.stringify(lembrete) + ')',
    'Lembrete de backup indisponível',
  );
  const avisoPresente = '!!document.querySelector(' + JSON.stringify(lembrete) + ')';
  const sino = "document.querySelector('.cash-notificacoes-abrir')";
  const contarNaoLidos = () =>
    avaliar(
      primeiro,
      `Number(${sino}?.querySelector('.cash-notificacoes-contador')?.textContent || 0)`,
    );
  const contadorInicial = await contarNaoLidos();
  await avaliar(primeiro, `document.querySelector(${JSON.stringify(lembrete + ' a')}).focus()`);
  for (const largura of [320, 390, 768, 2560, 3440, 1440]) {
    await primeiro('Emulation.setDeviceMetricsOverride', {
      width: largura,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport do aviso não aplicado');
    // O aviso fixo usa a largura útil, que exclui a barra de rolagem vertical.
    const tamanho = await avaliar(
      primeiro,
      `(() => {
        const aviso = document.querySelector(${JSON.stringify(lembrete)});
        const caixa = aviso.getBoundingClientRect();
        const host = aviso.closest('app-aviso-recolhivel');
        const sino = document.querySelector('.cash-notificacoes-abrir').getBoundingClientRect();
        const nav = document.querySelector('.cash-nav').getBoundingClientRect();
        return { larguraUtil: document.documentElement.clientWidth, altura: caixa.height, largura: caixa.width, esquerda: caixa.left, direita: caixa.right, topo: caixa.top, fundo: caixa.bottom, fixo: getComputedStyle(host).position, sinoFundo: sino.bottom, navTopo: nav.top, controles: [...aviso.querySelectorAll('a, button')].map(item => item.getBoundingClientRect().height) };
      })()`,
    );
    assert.equal(tamanho.fixo, 'fixed', 'Aviso não flutua sobre a página');
    assert.ok(
      tamanho.altura >= 70 &&
        tamanho.altura <= 144 &&
        tamanho.largura >= 280 &&
        tamanho.largura <= 352,
      'Tamanho do aviso inadequado: ' + largura,
    );
    assert.ok(
      tamanho.esquerda >= 8 &&
        tamanho.direita <= tamanho.larguraUtil - 8 &&
        tamanho.topo > tamanho.sinoFundo,
      'Aviso fora da área útil: ' + largura,
    );
    if (largura < 768) {
      assert.ok(tamanho.fundo <= tamanho.navTopo - 8, 'Aviso encobre navegação mobile');
      assert.ok(
        Math.abs(tamanho.esquerda - (tamanho.larguraUtil - tamanho.direita)) <= 1,
        'Aviso descentralizado no mobile: ' + largura + ' ' + JSON.stringify(tamanho),
      );
    } else {
      const margemEsperada = Math.max(12, Math.min(largura * 0.02, 28));
      assert.ok(
        Math.abs(tamanho.larguraUtil - tamanho.direita - margemEsperada) <= 1,
        'Aviso perdeu alinhamento à direita no desktop: ' + largura + ' ' + JSON.stringify(tamanho),
      );
    }
    assert.ok(
      tamanho.controles.every((altura) => altura >= 44),
      'Alvo do lembrete de backup pequeno: ' + largura,
    );
    if (largura === 390) await salvarCaptura('backup-aviso-390.png');
  }
  await aguardar(5100);
  assert.equal(await avaliar(primeiro, avisoPresente), true, 'Lembrete sumiu com foco no controle');
  await salvarCaptura('backup-aviso-1440.png');
  const topoConteudo = await avaliar(
    primeiro,
    "document.querySelector('app-dashboard-page h1').getBoundingClientRect().top",
  );
  const movimento = await avaliar(
    primeiro,
    `new Promise(resolve => {
      const aviso = document.querySelector('app-aviso-recolhivel .aviso');
      const inicial = aviso.getBoundingClientRect();
      const destino = ${sino}.getBoundingClientRect();
      const distancia = caixa => Math.hypot(caixa.x + caixa.width / 2 - destino.x - destino.width / 2, caixa.y + caixa.height / 2 - destino.y - destino.height / 2);
      const prazo = performance.now() + 8500;
      const medir = () => {
        const animacao = aviso.getAnimations().find(item => item.effect?.getTiming().duration === 1000);
        if (animacao && Number(animacao.currentTime) >= 430 && Number(animacao.currentTime) <= 650) {
          const atual = aviso.getBoundingClientRect();
          animacao.pause();
          return resolve({ original: aviso.isConnected && aviso.contains(document.querySelector(${JSON.stringify(lembrete)})), visivel: Number(getComputedStyle(aviso).opacity), distancia: distancia(atual), inicial: distancia(inicial), largura: atual.width, larguraInicial: inicial.width, subiu: atual.top < inicial.top });
        }
        if (performance.now() > prazo || !aviso.isConnected) return resolve(null);
        requestAnimationFrame(medir);
      };
      ${sino}.focus();
      requestAnimationFrame(medir);
    })`,
    11000,
  );
  assert.ok(
    movimento?.original && movimento.visivel >= 0.9 && movimento.subiu,
    'O aviso deve subir visível, sem trocar de elemento',
  );
  assert.ok(
    movimento.distancia < movimento.inicial * 0.75 &&
      movimento.distancia > movimento.inicial * 0.15 &&
      movimento.largura < movimento.larguraInicial &&
      movimento.largura > movimento.larguraInicial * 0.5,
    'Trajetória intermediária ilegível',
  );
  assert.equal(await contarNaoLidos(), contadorInicial, 'Contador mudou antes da chegada');
  await salvarCaptura('backup-trajeto-1440.png');
  const chegada = await avaliar(
    primeiro,
    `new Promise(resolve => {
      const aviso = document.querySelector('app-aviso-recolhivel .aviso');
      const destino = ${sino};
      const animacao = aviso.getAnimations().find(item => item.effect?.getTiming().duration === 1000);
      if (!animacao) return resolve(null);
      const prazo = performance.now() + 3000;
      let proximo = null;
      const medir = () => {
        const tempo = Number(animacao.currentTime);
        if (aviso.isConnected && tempo >= 840 && tempo < 990) {
          const atual = aviso.getBoundingClientRect();
          const alvo = destino.getBoundingClientRect();
          proximo = { distancia: Math.hypot(atual.x + atual.width / 2 - alvo.x - alvo.width / 2, atual.y + atual.height / 2 - alvo.y - alvo.height / 2), opacidade: Number(getComputedStyle(aviso).opacity) };
        }
        if (!aviso.isConnected) {
          const pulso = destino.getAnimations().some(item => item.effect?.getTiming().duration === 360);
          if (pulso) return resolve({ proximo, pulso });
        }
        if (performance.now() > prazo) return resolve(null);
        requestAnimationFrame(medir);
      };
      animacao.play();
      requestAnimationFrame(medir);
    })`,
  );
  assert.ok(
    chegada?.pulso &&
      chegada.proximo?.distancia < movimento.inicial * 0.15 &&
      chegada.proximo.opacidade >= 0.8,
    'Aviso deve chegar visível ao sino e provocar feedback de chegada',
  );
  await salvarCaptura('backup-chegada-1440.png');
  await esperar(primeiro, '!' + avisoPresente, 'Lembrete não recolheu');
  assert.equal(
    await avaliar(
      primeiro,
      "document.querySelector('app-dashboard-page h1').getBoundingClientRect().top",
    ),
    topoConteudo,
    'Recolhimento deslocou o conteúdo',
  );
  assert.equal(await contarNaoLidos(), contadorInicial + 1, 'Sino não recebeu o aviso');
  assert.equal(
    await avaliar(primeiro, 'document.documentElement.dataset.avisoRecolhimento'),
    'trajeto-concluido',
    'Diagnóstico não confirmou a conclusão da trajetória',
  );
  await avaliar(primeiro, `${sino}.click()`);
  const avisoCentral = '[data-notificacao-backup]';
  await esperar(
    primeiro,
    `!!document.querySelector('.cash-central[open] ${avisoCentral}')`,
    'Backup indisponível na central',
  );
  for (const largura of [320, 390, 1440, 3440]) {
    await primeiro('Emulation.setDeviceMetricsOverride', {
      width: largura,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await esperar(
      primeiro,
      `innerWidth === ${largura} && (() => {
        const central = document.querySelector('.cash-central');
        const caixa = central.getBoundingClientRect();
        return caixa.left >= -1 && caixa.right <= innerWidth + 1 && caixa.top >= -1 && caixa.bottom <= innerHeight + 1 && central.scrollWidth <= central.clientWidth + 1;
      })()`,
      'Central fora da tela: ' + largura,
    );
    assert.equal(
      await avaliar(primeiro, "document.querySelectorAll('.cash-central details').length"),
      0,
    );
    if (largura === 390 || largura === 1440) {
      await auditoria?.auditar(primeiro, 'central/' + largura);
      await salvarCaptura('backup-central-' + largura + '.png');
      await clicarFundoDialogo(
        primeiro,
        "document.querySelector('.cash-central[open]')",
        largura === 390,
      );
      await esperar(
        primeiro,
        "!document.querySelector('.cash-central[open]')",
        'Clique fora não fechou a central: ' + largura,
      );
      await avaliar(primeiro, `${sino}.focus(); ${sino}.click()`);
      await esperar(
        primeiro,
        `!!document.querySelector('.cash-central[open] ${avisoCentral}')`,
        'Central não reabriu após clique fora',
      );
    }
  }
  await primeiro('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await avaliar(primeiro, "document.querySelectorAll('.cash-central-filtros button')[2].click()");
  await esperar(
    primeiro,
    "document.querySelectorAll('.cash-central-filtros button')[2].getAttribute('aria-pressed') === 'true' && !document.querySelector('.cash-central [data-notificacao-backup]') && !!document.querySelector('.cash-central-lista')",
    'Histórico não substituiu a lista ativa',
  );
  await avaliar(primeiro, "document.querySelectorAll('.cash-central-filtros button')[0].click()");
  await esperar(
    primeiro,
    `!!document.querySelector('.cash-central[open] ${avisoCentral}')`,
    'Retorno ao filtro Todas perdeu o backup',
  );
  await avaliar(primeiro, `document.querySelector('${avisoCentral} a').click()`);
  await esperar(
    primeiro,
    "location.pathname === '/configuracoes' && location.hash === '#backup-dados'",
    'Lembrete não abriu as opções de backup',
  );
  assert.equal(
    await contarNaoLidos(),
    contadorInicial,
    'Revisar backup não marcou a notificação como lida',
  );
  await primeiro('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });
  await abrirAparenciaMovimento();
  await escolherMovimento('reduzidas', 'reduzido');
  await avaliar(
    primeiro,
    `document.querySelector('.cash-configuracoes-abas a[href$="#backup-dados"]').click()`,
  );
  await esperar(primeiro, "location.hash === '#backup-dados'", 'Backup indisponível');
  await recarregar(primeiro);
  await esperar(primeiro, avisoPresente, 'Lembrete indisponível após reabrir');
  await avaliar(
    primeiro,
    `(() => {
      const aviso = document.querySelector('app-aviso-recolhivel .aviso');
      window.cashAnimouBackup = false;
      const observar = () => {
        if (!aviso?.isConnected) return;
        if (aviso.getAnimations().length) window.cashAnimouBackup = true;
        requestAnimationFrame(observar);
      };
      observar();
    })()`,
  );
  await esperar(primeiro, '!' + avisoPresente, 'Lembrete não recolheu em movimento reduzido');
  assert.equal(
    await avaliar(primeiro, 'window.cashAnimouBackup'),
    false,
    'Movimento reduzido ativou a animação',
  );
  assert.equal(
    await avaliar(primeiro, 'document.documentElement.dataset.avisoRecolhimento'),
    'movimento-reduzido',
    'Motivo de ausência de trajetória divergente',
  );
  await avaliar(primeiro, `${sino}.click()`);
  await avaliar(
    primeiro,
    `(() => {
      const botao = document.querySelector('${avisoCentral} button[aria-label="Dispensar lembretes de backup"]');
      botao.focus();
      botao.click();
    })()`,
  );
  await esperar(
    primeiro,
    `!document.querySelector('${avisoCentral}') && document.activeElement.id === 'cash-central-titulo'`,
    'Dispensa não devolveu o foco à central',
  );
  await recarregar(primeiro);
  await esperar(
    primeiro,
    `(() => {
      const rotulo = [...document.querySelectorAll('app-destino-backup label')].find(item => item.textContent.includes('Lembrar de proteger meus dados'));
      const preferencia = rotulo?.querySelector('input');
      return preferencia && !preferencia.disabled && !preferencia.checked && !document.querySelector(${JSON.stringify(lembrete)});
    })()`,
    'Dispensa do lembrete não persistiu após recarregar',
  );
  await abrirAparenciaMovimento();
  await escolherMovimento('sistema', 'completo');
  console.log(
    'Lembrete de backup: trajetória com opção completa, ausência de trajetória com opção reduzida, foco e dispensa persistente confirmados.',
  );
  // Manter a base mínima das regressões anteriores; esta segunda base exercita séries preenchidas.
  await restaurarHistorico();
  for (const tema of ['escuro', 'claro']) {
    await avaliar(
      primeiro,
      `if (document.documentElement.dataset.tema !== ${JSON.stringify(tema)}) { document.querySelector('.cash-perfil-abrir').click(); document.querySelector('.cash-tema-alternar').click(); }`,
    );
    await esperar(
      primeiro,
      `document.documentElement.dataset.tema === ${JSON.stringify(tema)}`,
      'Tema da demonstração histórica não aplicado',
    );
    for (const largura of [390, 1440, 3440]) {
      await primeiro('Emulation.setDeviceMetricsOverride', {
        width: largura,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await esperar(primeiro, 'innerWidth === ' + largura, 'Viewport histórico não aplicado');
      await navegar('Dashboard');
      await esperar(
        primeiro,
        "!!document.querySelector('[data-dashboard-modo=analise]') && !!document.querySelector('[data-indicador=despesas]')",
        'Resumo histórico indisponível',
      );
      await avaliar(primeiro, "document.querySelector('[data-dashboard-modo=analise]').click()");
      const dadosEvolucao =
        "document.querySelector('app-grafico-evolucao-financeira .cash-grafico-dados app-botao button')";
      await esperar(primeiro, '!!' + dadosEvolucao, 'Evolução histórica indisponível');
      await aguardarLayoutEstavel(primeiro, 'historico/evolucao/' + largura + '/' + tema);
      await esperar(
        primeiro,
        "[...document.querySelectorAll('app-grafico-evolucao-financeira .apexcharts-marker')].filter(m => m.getBBox().height > 0 && m.getBBox().width > 0).length >= 12",
        'Evolução não apresentou os seis meses de receitas e despesas',
      );
      await avaliar(
        primeiro,
        "document.querySelector('app-grafico-evolucao-financeira').scrollIntoView({ block: 'center', behavior: 'instant' })",
      );
      await aguardarLayoutEstavel(primeiro, 'historico/linhas/' + largura + '/' + tema);
      if (largura !== 3440) {
        await auditoria?.auditar(primeiro, 'historico/evolucao/' + largura + '/' + tema);
      }
      await salvarCaptura('historico-evolucao-' + largura + '-' + tema + '.png');
      await avaliar(primeiro, dadosEvolucao + '.focus(); ' + dadosEvolucao + '.click()');
      const tabelaHistorica =
        "document.querySelector('app-grafico-evolucao-financeira dialog[open]')";
      await esperar(
        primeiro,
        `(() => {
          const linhas = [...(${tabelaHistorica}?.querySelectorAll('tbody tr') ?? [])];
          return linhas.length === 12 && linhas.every(linha => linha.querySelector('td')?.textContent.includes('R$'));
        })()`,
        'Alternativa textual do histórico não contém os doze valores registrados',
      );
      await aguardarLayoutEstavel(primeiro, 'historico/dados/' + largura + '/' + tema);
      await clicarFundoDialogo(primeiro, tabelaHistorica, largura === 390);
      await esperar(
        primeiro,
        '!' + tabelaHistorica + ' && document.activeElement === ' + dadosEvolucao,
        'Tabela histórica não devolveu o foco',
      );
      await selecionarAnalise(primeiro, 'gastos', 'categorias');
      await esperar(
        primeiro,
        "!!document.querySelector('app-grafico-donut-apex .apexcharts-svg')",
        'Distribuição histórica indisponível',
      );
      await aguardarLayoutEstavel(primeiro, 'historico/distribuicao/' + largura + '/' + tema);
      await salvarCaptura('historico-distribuicao-' + largura + '-' + tema + '.png');
      for (const [grupo, pagina] of [
        ['geral', 'saldo'],
        ['gastos', 'frequencia'],
        ['gastos', 'composicao'],
        ['tendencias', 'comparacao'],
        ['tendencias', 'intensidade'],
      ]) {
        await selecionarAnalise(primeiro, grupo, pagina);
        await aguardarLayoutEstavel(primeiro, 'historico/' + pagina + '/' + largura + '/' + tema);
        assert.ok(
          await avaliar(
            primeiro,
            "document.querySelectorAll('[data-analise-ativa]').length === 1 && document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1",
          ),
          'Análise fora da largura ou mais de uma página montada: ' + pagina,
        );
        if (pagina === 'saldo' || pagina === 'frequencia') {
          await esperar(
            primeiro,
            "!!document.querySelector('[data-analise-ativa] .apexcharts-svg')",
            'Gráfico histórico não renderizou: ' + pagina,
          );
        }
        if (largura < 768) {
          await avaliar(
            primeiro,
            "document.querySelector('.cash-dashboard-modos button[aria-pressed=true]').focus({ preventScroll: true })",
          );
          await esperar(
            primeiro,
            `(() => {
              const barra = document.querySelector('.cash-dashboard-modos');
              const caixa = barra.getBoundingClientRect();
              const cabecalho = document.querySelector('.cash-header').getBoundingClientRect();
              const dock = document.querySelector('.cash-nav').getBoundingClientRect();
              const foco = document.activeElement;
              const alvo = foco.getBoundingClientRect();
              return barra.contains(foco) && caixa.top >= cabecalho.bottom - 1 &&
                caixa.bottom <= dock.top + 1 &&
                foco.contains(document.elementFromPoint(alvo.left + alvo.width / 2, alvo.top + alvo.height / 2));
            })()`,
            'Navegação focada encoberta após alternar análise: ' + pagina,
          );
        }
        if (largura !== 3440) {
          await auditoria?.auditar(primeiro, 'historico/' + pagina + '/' + largura + '/' + tema);
        }
        await avaliar(
          primeiro,
          "document.querySelector('[data-analise-ativa]').scrollIntoView({ block: 'center', behavior: 'instant' })",
        );
        await salvarCaptura('historico-' + pagina + '-' + largura + '-' + tema + '.png');
      }
      await avaliar(
        primeiro,
        "document.querySelector('[data-dashboard-modo=indicadores]').click()",
      );
      await esperar(
        primeiro,
        "!!document.querySelector('.cash-compromisso-barra') && document.querySelector('[data-dashboard-modo=indicadores]').getAttribute('aria-current') === 'page'",
        'Indicadores históricos indisponíveis',
      );
      await avaliar(
        primeiro,
        "document.querySelector('.cash-compromisso-destaque').scrollIntoView({ block: 'center', behavior: 'instant' })",
      );
      await aguardarLayoutEstavel(primeiro, 'historico/indicadores/' + largura + '/' + tema);
      assert.ok(
        await avaliar(
          primeiro,
          `(() => {
            const detalhes = document.querySelector('.cash-dashboard-indicadores > .cash-dashboard-detalhes');
            const objetivo = detalhes?.querySelector('app-objetivo-economia-card');
            const grupo = document.querySelector('.cash-dashboard-indicadores > .cash-resumo');
            if (!detalhes || !objetivo || !grupo) return false;
            const painel = grupo.parentElement;
            const cartoes = [...grupo.children].map(item => item.getBoundingClientRect());
            const gap = parseFloat(getComputedStyle(painel).rowGap);
            const gapCartoes = parseFloat(getComputedStyle(grupo).rowGap);
            const compromissos = painel.querySelector('.cash-indicadores-compromissos');
            if (!compromissos) return false;
            const area = painel.getBoundingClientRect();
            const meta = objetivo.getBoundingClientRect();
            const renda = compromissos.getBoundingClientRect();
            const larguraIntegral = [meta, renda].every(caixa =>
              Math.abs(caixa.left - area.left) <= 1 && Math.abs(caixa.width - area.width) <= 1);
            return larguraIntegral && renda.top - meta.bottom >= 15 &&
              gap >= 16 && gapCartoes >= 12 && cartoes.length === 3 &&
              Math.abs(objetivo.getBoundingClientRect().width - detalhes.clientWidth) <= 1 &&
              grupo.getAttribute('role') === 'group' &&
              grupo.getAttribute('aria-label') === 'Outros indicadores financeiros';
          })()`,
        ),
        'Objetivo comprimido ou indicadores sem agrupamento acessível em ' + largura + '/' + tema,
      );
      if (largura !== 3440) {
        await auditoria?.auditar(primeiro, 'historico/indicadores/' + largura + '/' + tema);
      }
      await salvarCaptura('historico-indicadores-' + largura + '-' + tema + '.png');
      await navegar('Transações');
      const combinado = "document.querySelector('[data-modo-transacoes=combinado]')";
      const mapaHistorico = "document.querySelector('[data-modo-mapa=historico]')";
      await esperar(
        primeiro,
        combinado + '?.checkVisibility() && !' + combinado + '.disabled',
        'Modo combinado indisponível nas transações históricas',
      );
      await avaliar(primeiro, combinado + '.click()');
      await esperar(
        primeiro,
        combinado + "?.getAttribute('aria-pressed') === 'true'",
        'Modo combinado não foi ativado',
      );
      await selecionarAnalise(primeiro, 'tendencias', 'intensidade');
      await esperar(
        primeiro,
        mapaHistorico + '?.checkVisibility() && !' + mapaHistorico + '.disabled',
        'Mapa de despesas indisponível',
      );
      await avaliar(primeiro, mapaHistorico + '.click()');
      await esperar(
        primeiro,
        mapaHistorico + "?.getAttribute('aria-pressed') === 'true'",
        'Modo histórico do mapa não foi ativado',
      );
      await esperar(
        primeiro,
        `(() => {
          const meses = [...document.querySelectorAll('.cash-mapa-historico .cash-mapa-mes')];
          return meses.length === 4 &&
            meses.every(mes => mes.querySelector('button.cash-mapa-dia:not([data-intensidade="0"])')) &&
            meses.every(mes => [...mes.querySelectorAll('button[data-data]')].some(dia => dia.querySelector('.sr-only')?.textContent.includes('R$')));
        })()`,
        'O mapa não apresentou registros nos quatro meses',
      );
      await avaliar(
        primeiro,
        "document.querySelector('.cash-mapa-visual').scrollIntoView({ block: 'center', behavior: 'instant' })",
      );
      await aguardarLayoutEstavel(primeiro, 'historico/mapa/' + largura + '/' + tema);
      assert.ok(
        await avaliar(
          primeiro,
          "document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector('.cash-mapa-visual').scrollWidth <= document.querySelector('.cash-mapa-visual').clientWidth + 1",
        ),
        'Overflow no mapa preenchido',
      );
      if (largura !== 3440) {
        await auditoria?.auditar(primeiro, 'historico/mapa/' + largura + '/' + tema);
      }
      await salvarCaptura('historico-mapa-' + largura + '-' + tema + '.png');
      await navegar('Planejamento');
      await esperar(
        primeiro,
        "document.querySelector('#titulo-objetivo')?.innerText.includes('Yamaha R3')",
        'Objetivo fictício nomeado indisponível',
      );
      await aguardarLayoutEstavel(primeiro, 'historico/objetivo/' + largura + '/' + tema);
      assert.ok(
        await avaliar(primeiro, 'document.documentElement.scrollWidth <= innerWidth + 1'),
        'Nome longo do objetivo causou overflow',
      );
      await avaliar(
        primeiro,
        "document.querySelector('#painel-objetivo').scrollIntoView({ block: 'start', behavior: 'instant' })",
      );
      await salvarCaptura('historico-planejamento-' + largura + '-' + tema + '.png');
    }
  }
  console.log(
    'Histórico fictício: seis meses de evolução e quatro meses de intensidade preenchidos.',
  );
  auditoria?.finalizar();
  if (pastaCapturasRelease) validarCapturasRelease(capturas);
  console.log(
    'Interações premium: privacidade, filtros, agrupamento, preferência e carteira confirmadas.',
  );
  console.log(
    gerarCapturas
      ? 'DEMONSTRACAO_OK: capturas fictícias em ' + capturas
      : 'DEMONSTRACAO_OK: todos os cenários aprovados, sem gerar imagens.',
  );
}
