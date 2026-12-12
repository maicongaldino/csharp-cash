import { createRequire } from 'node:module';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

/** Auditoria opt-in do build local, com dados fictícios. Não injeta código na distribuição. */
export async function criarAuditoriaAcessibilidade() {
  let fonte;
  try {
    fonte = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');
  } catch (erro) {
    throw new Error('Instale axe-core como devDependency pelo npm antes de executar --axe.', {
      cause: erro,
    });
  }

  await mkdir(resolve('.test-build'), { recursive: true });
  const pasta = await mkdtemp(resolve('.test-build', 'axe-'));
  const relatorio = resolve(pasta, 'relatorio.json');
  const resultados = [];

  async function avaliar(comando, expression, contextId) {
    const resposta = await comando(
      'Runtime.evaluate',
      { expression, contextId, returnByValue: true, awaitPromise: true },
      60_000,
    );
    if (resposta.exceptionDetails) {
      throw new Error(
        resposta.exceptionDetails.exception?.description ?? resposta.exceptionDetails.text,
      );
    }
    return resposta.result.value;
  }

  async function auditar(comando, contexto) {
    const { frameTree } = await comando('Page.getFrameTree');
    const { executionContextId } = await comando('Page.createIsolatedWorld', {
      frameId: frameTree.frame.id,
      worldName: 'cash-auditoria-acessibilidade',
    });
    // CDP é usado apenas no perfil descartável. CSP/headers do candidato permanecem intactos.
    await avaliar(comando, fonte + '\n; void 0;', executionContextId);
    const resultado = await avaliar(
      comando,
      `(async () => {
        if (!globalThis.axe?.run) throw new Error('axe-core indisponível');
        const dados = await globalThis.axe.run(document, {
          runOnly: { type: 'tag', values: ${JSON.stringify(tags)} },
        });
        const resumir = regras => regras.map(regra => ({
          id: regra.id,
          impact: regra.impact,
          helpUrl: regra.helpUrl,
          alvos: regra.nodes.map(no => no.target),
          detalhes: regra.nodes.map(no => ({
            resumo: no.failureSummary,
            verificacoes: [...no.any, ...no.all, ...no.none].map(verificacao => ({
              mensagem: verificacao.message,
              relacionados: verificacao.relatedNodes.map(relacionado => relacionado.target),
            })),
          })),
        }));
        return {
          versao: dados.testEngine.version,
          aprovadas: dados.passes.length,
          violacoes: resumir(dados.violations),
          revisarManualmente: resumir(dados.incomplete),
        };
      })()`,
      executionContextId,
    );
    assert.ok(
      resultado.aprovadas + resultado.violacoes.length + resultado.revisarManualmente.length > 0,
      'Nenhuma regra aplicável executada: ' + contexto,
    );
    resultados.push({ contexto, ...resultado });
    // Preservar evidências parciais mesmo se outra jornada falhar.
    await writeFile(relatorio, JSON.stringify({ tags, resultados }, null, 2) + '\n');
  }

  function finalizar() {
    assert.ok(resultados.length > 0, 'Auditoria solicitada, mas nenhum cenário foi executado.');
    const violacoes = resultados.reduce((total, item) => total + item.violacoes.length, 0);
    const manuais = resultados.reduce((total, item) => total + item.revisarManualmente.length, 0);
    console.log(
      `Axe: ${resultados.length} cenários, ${violacoes} regras com violações, ${manuais} revisões manuais. Relatório: ${relatorio}`,
    );
    assert.equal(violacoes, 0, 'Corrija as violações WCAG registradas em ' + relatorio);
  }

  return { auditar, finalizar };
}
