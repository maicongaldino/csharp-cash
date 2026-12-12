import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

function hashManifesto(build) {
  return createHash('sha1').update(JSON.stringify(build.manifesto)).digest('hex');
}

/** Retorno por nova compilação do mesmo código, sem mutar manifestos ou limpar caches. */
function validarRetorno(atual, anterior, retorno, commitEsperado) {
  assert.ok(anterior, 'Retorno exige candidato anterior.');
  assert.match(atual.identidade.commit ?? '', /^[a-f0-9]{40}$/);
  assert.match(commitEsperado ?? '', /^[a-f0-9]{40}$/);
  assert.equal(
    retorno.identidade.commit,
    commitEsperado,
    'Retorno deve usar a fonte atual comprovada.',
  );
  assert.ok(
    Number.isFinite(Date.parse(retorno.identidade.compiladoEm)) &&
      Date.parse(retorno.identidade.compiladoEm) > Date.parse(atual.identidade.compiladoEm),
    'Retorno deve ser uma compilação posterior identificável.',
  );
  const hash = hashManifesto(retorno);
  assert.notEqual(hash, hashManifesto(atual), 'Manifesto de retorno já conhecido.');
  assert.notEqual(hash, hashManifesto(anterior), 'Manifesto de retorno coincide com o anterior.');
  const hashesAtuais = new Set(Object.values(atual.manifesto.hashTable));
  assert.ok(
    Object.entries(retorno.manifesto.hashTable).some(
      ([url, valor]) => /^\/(?:main|chunk)[^/]*\.js$/.test(url) && !hashesAtuais.has(valor),
    ),
    'Identidade de retorno deve estar incorporada ao JavaScript compilado.',
  );
}

export function validarRetornoRollback(atual, anterior, retorno) {
  validarRetorno(atual, anterior, retorno, atual.identidade.commit);
}

/** Usar apenas após triagem dos recibos e correspondência da árvore da fonte integrada. */
export function validarRetornoHomologado(atual, anterior, retorno, commitIntegrado) {
  assert.equal(retorno.identidade.execucao, null, 'Retorno deve ser um build diagnóstico local.');
  assert.equal(retorno.identidade.tentativa, null, 'Retorno não pode inventar tentativa de CI.');
  validarRetorno(atual, anterior, retorno, commitIntegrado);
}
