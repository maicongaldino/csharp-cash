// Separar o código fixo executado pelo CDP dos dados enviados como argumentos.
async function chamar(comando, functionDeclaration, valores) {
  const contexto = await comando('Runtime.evaluate', {
    expression: 'globalThis',
    returnByValue: false,
  });
  if (contexto.exceptionDetails) {
    throw new Error(
      contexto.exceptionDetails.exception?.description ?? contexto.exceptionDetails.text,
    );
  }
  const objectId = contexto.result?.objectId;
  if (!objectId) throw new Error('Contexto do navegador indisponível.');
  try {
    const resposta = await comando('Runtime.callFunctionOn', {
      objectId,
      functionDeclaration,
      arguments: valores.map((value) => ({ value })),
      returnByValue: true,
      awaitPromise: true,
    });
    if (resposta.exceptionDetails) {
      throw new Error(
        resposta.exceptionDetails.exception?.description ?? resposta.exceptionDetails.text,
      );
    }
    return resposta.result.value;
  } finally {
    await comando('Runtime.releaseObject', { objectId });
  }
}

export function preencherRascunho(comando, modal, campo, valor) {
  return chamar(
    comando,
    `function (modal, campo, valor) {
      const entrada = document.querySelector(modal)?.querySelector(campo);
      if (!entrada) throw new Error('Campo de rascunho indisponível.');
      entrada.value = valor;
      entrada.dispatchEvent(new Event('input', { bubbles: true }));
    }`,
    [modal, campo, valor],
  );
}

export function rascunhoPreservado(comando, modal, campo, valor, confirmacao) {
  return chamar(
    comando,
    `function (modal, campo, valor, confirmacao) {
      const entrada = document.querySelector(modal)?.querySelector(campo);
      return entrada?.value === valor && !document.querySelector(confirmacao);
    }`,
    [modal, campo, valor, confirmacao],
  );
}
