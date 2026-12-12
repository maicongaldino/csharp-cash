import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarRegistro, extrairNotas } from '../tools/publicacao/registro-release.mjs';

const dados = {
  versao: '0.1.0',
  commit: 'a'.repeat(40),
  manifesto: 'b'.repeat(64),
  tags: [],
  releases: [],
};
const tag = { name: 'v0.1.0', commit: { sha: dados.commit } };
const release = {
  tag_name: tag.name,
  draft: true,
  prerelease: false,
  body:
    'Notas\nCASH-COMMIT: ' + dados.commit + '\nCASH-MANIFESTO-SHA256: ' + dados.manifesto + '\n',
};

test('Registro_QuandoPrimeiraReleaseValida_DevePermitir', () => {
  assert.deepEqual(validarRegistro(dados), { tag: 'v0.1.0', estado: 'nova', tagExiste: false });
  assert.throws(() => validarRegistro({ ...dados, versao: '0.0.1' }), /superior/);
});

test('Registro_QuandoReexecucaoIdentica_DeveReutilizar', () => {
  assert.equal(validarRegistro({ ...dados, tags: [tag], releases: [release] }).estado, 'rascunho');
  assert.equal(
    validarRegistro({ ...dados, tags: [tag], releases: [{ ...release, draft: false }] }).estado,
    'publicada',
  );
  assert.equal(validarRegistro({ ...dados, tags: [tag] }).tagExiste, true);
});

test('Registro_QuandoVersaoOuConteudoDiverge_DeveRejeitar', () => {
  assert.throws(
    () => validarRegistro({ ...dados, tags: [{ ...tag, commit: { sha: 'c'.repeat(40) } }] }),
    /outro commit/,
  );
  assert.throws(
    () =>
      validarRegistro({
        ...dados,
        tags: [tag],
        releases: [{ ...release, body: 'Outro candidato' }],
      }),
    /não corresponde/,
  );
  assert.throws(
    () => validarRegistro({ ...dados, tags: [tag], releases: [{ ...release, prerelease: true }] }),
    /não corresponde/,
  );
  assert.throws(
    () => validarRegistro({ ...dados, tags: [{ ...tag, name: 'v0.2.0' }] }),
    /superior/,
  );
});

test('Registro_QuandoChangelogIncompleto_DeveBloquearAntesDoDeploy', () => {
  const notas =
    '# Changelog\n\n## v0.1.0 — 2026-12-06\n\n- Nova interface\n\n## v0.0.1 — 2026-11-01\n\n- Versão anterior';
  assert.equal(extrairNotas(notas, '0.1.0'), '## v0.1.0 — 2026-12-06\n\n- Nova interface');
  assert.throws(() => extrairNotas(notas, '0.2.0'), /ausente/);
  assert.throws(
    () => extrairNotas(notas + '\n\n## v0.1.0 — 2026-12-07\n\n- Duplicada', '0.1.0'),
    /duplicado/,
  );
  assert.throws(() => extrairNotas('## v0.1.0 — 2026-12-06\n\n', '0.1.0'), /sem alterações/);
  assert.throws(
    () => extrairNotas('## v0.1.0 — 2026-12-06\n\n- Nota\nCASH-COMMIT: inválido', '0.1.0'),
    /reservados/,
  );
});
