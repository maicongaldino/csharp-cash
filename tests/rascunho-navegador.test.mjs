import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preencherRascunho, rascunhoPreservado } from '../tools/testes/rascunho-navegador.mjs';

function criarComando(resposta = { result: { value: true } }) {
  const chamadas = [];
  const comando = async (metodo, parametros) => {
    chamadas.push({ metodo, parametros });
    if (metodo === 'Runtime.evaluate') return { result: { objectId: 'contexto' } };
    if (metodo === 'Runtime.callFunctionOn') return resposta;
    if (metodo === 'Runtime.releaseObject') return {};
    throw new Error('Método CDP inesperado: ' + metodo);
  };
  return { comando, chamadas };
}

test('Rascunho_QuandoPreenche_DeveEnviarDadosSeparadosDoCodigo', async () => {
  const { comando, chamadas } = criarComando();
  const valores = ['#modal', 'input[data-campo="nome"]', 'Texto com aspas " e quebra\n de linha'];
  await preencherRascunho(comando, ...valores);
  assert.deepEqual(
    chamadas.map((item) => item.metodo),
    ['Runtime.evaluate', 'Runtime.callFunctionOn', 'Runtime.releaseObject'],
  );
  assert.equal(chamadas[0].parametros.expression, 'globalThis');
  const chamada = chamadas[1].parametros;
  assert.deepEqual(
    chamada.arguments,
    valores.map((value) => ({ value })),
  );
  for (const valor of valores) assert.ok(!chamada.functionDeclaration.includes(valor));
  assert.deepEqual(chamadas[2].parametros, { objectId: 'contexto' });
});

test('Rascunho_QuandoVerifica_DevePreservarResultadoESepararArgumentos', async () => {
  const { comando, chamadas } = criarComando({ result: { value: false } });
  const valores = ['#modal', '#campo', 'Rascunho fictício', 'dialog[open]'];
  assert.equal(await rascunhoPreservado(comando, ...valores), false);
  assert.deepEqual(
    chamadas[1].parametros.arguments,
    valores.map((value) => ({ value })),
  );
  for (const valor of valores) {
    assert.ok(!chamadas[1].parametros.functionDeclaration.includes(valor));
  }
});

test('Rascunho_QuandoCdpFalha_DevePropagarErroELiberarObjeto', async () => {
  const { comando, chamadas } = criarComando({
    exceptionDetails: { exception: { description: 'Campo ausente' } },
  });
  await assert.rejects(preencherRascunho(comando, '#modal', '#campo', 'texto'), /Campo ausente/);
  assert.equal(chamadas.at(-1).metodo, 'Runtime.releaseObject');
});
