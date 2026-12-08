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
export async function medirHistorico({ comando, avaliar, esperar, navegar, opcoes, identidade, bytes }) {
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
  const registrar = async () =>
    writeFile(caminho, JSON.stringify(relatorio, null, 2) + '\n');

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
      ...relatorio.viewport, deviceScaleFactor: 1, mobile: false,
    });
    await comando('Emulation.setCPUThrottlingRate', { rate: cpu });
    await navegar('Transações');
    await esperar("!!document.querySelector('app-transacoes-page .cash-periodo-aplicado')", 'Histórico indisponível');
    await avaliar("document.querySelector('app-transacoes-page .cash-historico-modos button:first-child').click()");
    await esperar("document.querySelector('app-transacoes-page .cash-historico-modos button:first-child')?.getAttribute('aria-pressed') === 'true'", 'Modo lista indisponível');
    // Começar com a lista mensal vazia para medir a renderização de todo o histórico.
    assert.equal(await avaliar("document.querySelectorAll('app-transacoes-page .cash-transacao-linha').length"), 0, 'A lista inicial precisa estar vazia.');
    await avaliar("document.querySelector('app-transacoes-page app-botao-filtros button').click()");
    await esperar("!!document.querySelector('.cash-filtro-periodo app-modo-periodo')", 'Filtro indisponível');
    await avaliar("document.querySelector('.cash-filtro-periodo app-modo-periodo button:last-child').click()");
    relatorio.medicoes.antes = await memoria();
    await registrar();

    // Medir no relógio do navegador, do clique até a lista completa e duas oportunidades de pintura.
    // O prazo falha explicitamente em máquinas sem capacidade; não reduz o volume para aprovar.
    const resultado = await avaliar(`(async () => {
      const total = ${total};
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
        } while (linhas !== total);
        const domCompletoMs = performance.now() - inicio;
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const pinturaMs = performance.now() - inicio;
        await new Promise(r => setTimeout(r, 0));
        if (observador) {
          for (const entrada of observador.takeRecords()) tarefas.push(entrada.duration);
        }
        return {
          linhas, domCompletoMs, pinturaMs,
          longTasks: suportaLongTask ? { quantidade: tarefas.length, maiorMs: Math.max(0, ...tarefas) } : null,
          periodo: document.querySelector('.cash-periodo-aplicado')?.textContent.trim(),
        };
      } finally {
        observador?.disconnect();
      }
    })()`, 150000);
    assert.equal(resultado.linhas, total);
    assert.equal(resultado.periodo, 'Todo o histórico');
    assert.ok(Number.isFinite(resultado.pinturaMs) && resultado.pinturaMs >= resultado.domCompletoMs);
    relatorio.medicoes.renderizacao = resultado;
    relatorio.medicoes.depois = await memoria();
    await registrar();
    await navegar('Configurações');
    await esperar("!document.querySelector('app-transacoes-page') && !!document.querySelector('app-configuracoes-page')", 'Histórico não desmontou');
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
