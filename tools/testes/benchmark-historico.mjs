import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { totalmem, cpus, platform, release } from 'node:os';

export function lerOpcoesBenchmark(argumentos) {
  const volumes = argumentos.filter((arg) => arg.startsWith('--benchmark-historico'));
  const taxas = argumentos.filter((arg) => arg.startsWith('--cpu'));
  if (!volumes.length && !taxas.length) return null;
  if (volumes.length !== 1 || taxas.length > 1) {
    throw new Error('Informe um único --benchmark-historico=1000|10000|50000|100000 e --cpu=1|4.');
  }
  const volume = volumes[0].match(/^--benchmark-historico=(1000|10000|50000|100000)$/);
  const taxa = taxas.length ? taxas[0].match(/^--cpu=(1|4)$/) : null;
  if (!volume || (taxas.length && !taxa)) throw new Error('Opções de benchmark inválidas.');
  if (argumentos.includes('--demonstracao') || argumentos.includes('--axe')) {
    throw new Error('Benchmark e demonstração/axe são execuções separadas.');
  }
  return { total: Number(volume[1]), cpu: taxa ? Number(taxa[1]) : 1 };
}

/** Uma amostra por perfil descartável. Não é memória total de processo, Worker ou sistema. */
export async function medirHistorico({
  comando,
  avaliar,
  esperar,
  navegar,
  opcoes,
  identidade,
  bytes,
}) {
  const { total, cpu } = opcoes;
  await mkdir(resolve('.test-build'), { recursive: true });
  const pasta = await mkdtemp(resolve('.test-build', 'benchmark-historico-'));
  const caminho = resolve(pasta, 'relatorio.json');
  const relatorio = {
    identidade,
    navegador: await comando('Browser.getVersion'),
    ambiente: {
      plataforma: platform(),
      versaoSO: release(),
      processador: cpus()[0]?.model ?? null,
      cpusLogicas: cpus().length,
      ramBytes: totalmem(),
    },
    total,
    cpu,
    bytes,
    viewport: { width: 1440, height: 900 },
    estado: 'em_andamento',
    medicoes: {},
  };
  const registrar = async () => writeFile(caminho, JSON.stringify(relatorio, null, 2) + '\n');

  async function memoria() {
    const heap = await comando('Runtime.getHeapUsage');
    const dom = await comando('Memory.getDOMCounters');
    assert.ok(Number.isFinite(heap.usedSize) && heap.usedSize >= 0, 'Heap não informado.');
    assert.ok(Number.isFinite(dom.nodes) && dom.nodes > 0, 'DOM não informado.');
    return { heap, dom };
  }

  await registrar();
  try {
    await comando('Emulation.setDeviceMetricsOverride', {
      ...relatorio.viewport,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await comando('Emulation.setCPUThrottlingRate', { rate: cpu });
    await navegar('Transações');
    await esperar(
      "!!document.querySelector('app-transacoes-page .cash-periodo-aplicado')",
      'Histórico indisponível',
    );
    await avaliar(
      "document.querySelector('app-transacoes-page .cash-historico-modos button:first-child').click()",
    );
    await esperar(
      "document.querySelector('app-transacoes-page .cash-historico-modos button:first-child')?.getAttribute('aria-pressed') === 'true'",
      'Modo lista indisponível',
    );
    // Começar com a lista mensal vazia para medir a renderização de todo o histórico.
    assert.equal(
      await avaliar(
        "document.querySelectorAll('app-transacoes-page .cash-transacao-linha').length",
      ),
      0,
      'A lista inicial precisa estar vazia.',
    );
    await avaliar("document.querySelector('app-transacoes-page app-botao-filtros button').click()");
    await esperar(
      "!!document.querySelector('.cash-filtro-periodo app-modo-periodo')",
      'Filtro indisponível',
    );
    await avaliar(
      "document.querySelector('.cash-filtro-periodo app-modo-periodo button:last-child').click()",
    );
    relatorio.medicoes.antes = await memoria();
    await registrar();

    // Medir do clique até a primeira página completa, preservando o volume total do recorte.
    // O prazo falha explicitamente em máquinas sem capacidade; não reduz o volume para aprovar.
    const resultado = await avaliar(
      `(async () => {
      const total = ${total};
      const porPagina = 50;
      const botao = [...document.querySelectorAll('app-acoes-filtros button')]
        .find(b => b.textContent.trim() === 'Aplicar filtros');
      if (!botao || botao.disabled) throw new Error('Aplicar filtros indisponível');
      const tarefas = [];
      const suportaLongTask = PerformanceObserver.supportedEntryTypes?.includes('longtask') ?? false;
      const observador = suportaLongTask ? new PerformanceObserver(lista => {
        for (const entrada of lista.getEntries()) tarefas.push(entrada.duration);
      }) : null;
      observador?.observe({ type: 'longtask' });
      const inicio = performance.now();
      try {
        botao.click();
        let linhas;
        do {
          await new Promise(r => requestAnimationFrame(r));
          if (performance.now() - inicio > 120000) throw new Error('Prazo de renderização excedido');
          linhas = document.querySelectorAll('app-transacoes-page .cash-transacao-linha').length;
        } while (linhas !== porPagina ||
          Number(document.querySelector('.cash-historico-inicio')?.dataset.totalRegistros) !== total ||
          document.querySelector('.cash-historico-inicio')?.dataset.pagina !== '1');
        const domCompletoMs = performance.now() - inicio;
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const pinturaMs = performance.now() - inicio;
        await new Promise(r => setTimeout(r, 0));
        if (observador) {
          for (const entrada of observador.takeRecords()) tarefas.push(entrada.duration);
        }
        return {
          linhas, total, domCompletoMs, pinturaMs,
          longTasks: suportaLongTask ? { quantidade: tarefas.length, maiorMs: Math.max(0, ...tarefas) } : null,
          periodo: document.querySelector('.cash-periodo-aplicado')?.textContent.trim(),
        };
      } finally {
        observador?.disconnect();
      }
    })()`,
      150000,
    );
    assert.equal(resultado.linhas, 50);
    assert.equal(resultado.total, total);
    assert.equal(resultado.periodo, 'Todo o histórico');
    assert.ok(
      Number.isFinite(resultado.pinturaMs) && resultado.pinturaMs >= resultado.domCompletoMs,
    );
    relatorio.medicoes.renderizacao = resultado;
    relatorio.medicoes.depois = await memoria();
    await registrar();

    // Confirmar que a otimização não esconde registros, altera totais ou reduz o CSV.
    const pagina = '.cash-historico-inicio';
    const linhas =
      "Array.from(document.querySelectorAll('.cash-transacao-linha')).map(linha => linha.querySelector('p').textContent.trim())";
    const primeira = await avaliar(linhas);
    const ir = async (rotulo, numero) => {
      await avaliar(
        `document.querySelector('.cash-paginacao-historico button[aria-label="${rotulo}"]').click()`,
      );
      await esperar(
        `document.querySelector('${pagina}')?.dataset.pagina === '${numero}'`,
        'Página não aplicada: ' + numero,
      );
      assert.equal(await avaliar("document.querySelectorAll('.cash-transacao-linha').length"), 50);
      assert.equal(
        await avaliar("document.querySelector('.cash-historico-inicio').dataset.totalRegistros"),
        String(total),
      );
      assert.equal(
        await avaliar(
          "document.activeElement === document.querySelector('.cash-historico-inicio')",
        ),
        true,
        'Foco não retornou ao início da lista',
      );
    };
    await ir('Próxima página', 2);
    const segunda = await avaliar(linhas);
    assert.equal(new Set([...primeira, ...segunda]).size, 100, 'Registros repetidos entre páginas');
    await ir('Última página', total / 50);
    assert.equal(
      await avaliar(
        'document.querySelector(\'.cash-paginacao-historico button[aria-label="Próxima página"]\').disabled',
      ),
      true,
    );
    const ultima = await avaliar(linhas);
    assert.equal(new Set([...primeira, ...segunda, ...ultima]).size, 150, 'Última página repetida');
    const resumo = await avaliar(
      "document.querySelector('app-transacoes-page .cash-resumo-linha').textContent.trim()",
    );
    assert.ok(resumo.includes(total + ' registros'), 'Resumo do recorte incompleto: ' + resumo);
    assert.equal(
      await avaliar(`(() => {
      const totalEsperado = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(${total} * 1234 / 100);
      const normalizar = s => s.replace(/\\s/g, '');
      return normalizar(document.querySelector('app-transacoes-page .cash-resumo-linha strong').textContent) === normalizar(totalEsperado);
    })()`),
      true,
      'Total financeiro do recorte incompleto',
    );
    const csv = await avaliar(
      `(async () => {
      let arquivo;
      const criar = URL.createObjectURL;
      const clicar = HTMLAnchorElement.prototype.click;
      try {
        URL.createObjectURL = blob => { arquivo = blob; return criar.call(URL, blob); };
        HTMLAnchorElement.prototype.click = function () {
          if (!this.download.endsWith('.csv')) return clicar.call(this);
        };
        const botao = Array.from(document.querySelectorAll('app-transacoes-page button'))
          .find(b => b.textContent.trim() === 'Exportar CSV');
        if (!botao || botao.disabled) throw new Error('Exportação indisponível');
        botao.click();
        if (!(arquivo instanceof Blob)) throw new Error('CSV não gerado');
        const linhas = (await arquivo.text()).split('\\r\\n');
        const ids = new Set(linhas.slice(1).map(linha => linha.split(',')[0]));
        return { registros: linhas.length - 1, ids: ids.size };
      } finally {
        URL.createObjectURL = criar;
        HTMLAnchorElement.prototype.click = clicar;
      }
    })()`,
      30000,
    );
    assert.deepEqual(
      csv,
      { registros: total, ids: total },
      'CSV deve preservar todos os registros do recorte',
    );
    await ir('Primeira página', 1);
    assert.deepEqual(await avaliar(linhas), primeira, 'Ordem mudou ao retornar');
    await ir('Próxima página', 2);
    const buscar = async (termo) => {
      await avaliar(
        "document.querySelector('app-transacoes-page app-botao-filtros button').click()",
      );
      await esperar(
        "!!document.querySelector('.cash-filtros-campos input[type=search]')",
        'Busca indisponível',
      );
      await avaliar(`(() => {
        const campo = document.querySelector('.cash-filtros-campos input[type=search]');
        campo.value = ${JSON.stringify(termo)};
        campo.dispatchEvent(new Event('input', { bubbles: true }));
        Array.from(document.querySelectorAll('app-acoes-filtros button')).find(b => b.textContent.trim() === 'Aplicar filtros').click();
      })()`);
    };
    const prefixo = 'Registro fictício 1';
    const totalPrefixo = Array.from(
      { length: total },
      (_, i) => 'Registro fictício ' + (i + 1),
    ).filter((valor) => valor.includes(prefixo)).length;
    await buscar(prefixo);
    await esperar(
      `document.querySelector('.cash-historico-inicio')?.dataset.totalRegistros === '${totalPrefixo}' && document.querySelector('.cash-historico-inicio')?.dataset.pagina === '1'`,
      'Filtro não reiniciou a paginação',
    );
    assert.equal(await avaliar("document.querySelectorAll('.cash-transacao-linha').length"), 50);
    await buscar('Registro fictício ' + total);
    await esperar(
      "document.querySelectorAll('.cash-transacao-linha').length === 1 && !document.querySelector('.cash-paginacao-historico')",
      'Recorte único não ocultou paginação',
    );
    assert.equal(await avaliar(linhas + '[0]'), 'Registro fictício ' + total);
    await buscar('');
    await esperar(
      `document.querySelector('.cash-historico-inicio')?.dataset.totalRegistros === '${total}' && document.querySelector('.cash-historico-inicio')?.dataset.pagina === '1'`,
      'Limpar busca não restaurou o recorte',
    );
    for (const width of [320, 390]) {
      await comando('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await esperar('innerWidth === ' + width, 'Viewport não aplicado');
      assert.equal(
        await avaliar('document.documentElement.scrollWidth <= innerWidth + 1'),
        true,
        'Paginação excedeu a largura em ' + width,
      );
      await ir('Próxima página', 2);
      await ir('Página anterior', 1);
    }
    await comando('Emulation.setDeviceMetricsOverride', {
      ...relatorio.viewport,
      deviceScaleFactor: 1,
      mobile: false,
    });
    relatorio.medicoes.validacao = {
      primeira: true,
      segunda: true,
      ultima: true,
      csv,
      filtro: true,
      total: true,
      mobile: [320, 390],
    };
    // Diferentemente do baseline sem paginação, a amostra após sair inclui as interações acima.
    await registrar();
    await navegar('Configurações');
    await esperar(
      "!document.querySelector('app-transacoes-page') && !!document.querySelector('app-configuracoes-page')",
      'Histórico não desmontou',
    );
    relatorio.medicoes.aposSair = await memoria();
    relatorio.estado = 'medido';
    console.table(resultado);
    console.log('BENCHMARK_HISTORICO_MEDIDO: ' + caminho);
  } catch (erro) {
    relatorio.estado = 'falhou';
    relatorio.erro = erro instanceof Error ? erro.message : String(erro);
    throw erro;
  } finally {
    await registrar();
  }
}
