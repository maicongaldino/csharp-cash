import test from 'node:test';
import assert from 'node:assert/strict';
import { validarLimites } from '../../tools/qualidade/limites.mjs';

const origem = 'features/a/a.component';
const analisar = (codigo, extras = {}) =>
  validarLimites(
    new Map(
      Object.entries({ [origem]: codigo, 'features/b/b': '', ...extras }).map(([nome, texto]) => [
        'src/app/' + nome + '.ts',
        texto,
      ]),
    ),
    { paths: { '@b': ['./src/app/features/b/b'] } },
  );
for (const [motivo, codigo, extras] of [
  ['entre features', "import '../b/b'"],
  ['entre features', "export * from '../b/b'"],
  ['entre features', "import('@b')"],
  [
    'ciclo',
    "import './x'",
    { 'features/a/x': "import './y'", 'features/a/y': "import './a.component'" },
  ],
  ['plugin', "import '@capacitor/filesystem'"],
  ['SQL', "const sql='SELECT * FROM despesas'"],
  [
    'domínio',
    '',
    { 'design-system/d': "import '../shared/models/conta'", 'shared/models/conta': '' },
  ],
  ['core', '', { 'shared/novo': "import '../core/x'", 'core/x': '' }],
  ['externo', "import '../../../../../backend/x'"],
])
  test(motivo + ' ' + codigo, () =>
    assert.throws(() => analisar(codigo, extras), new RegExp(motivo)),
  );
test('composição e compartilhamento', () =>
  analisar("import '../../shared/x'", {
    'shared/x': '',
    'app.routes': "import('./features/a/a.component')",
    'platform/mobile/x': "import '@capacitor/filesystem'",
  }));

test('runner não importa a raiz', () =>
  assert.throws(
    () => validarLimites(new Map([['tools/x.mjs', "import '../../backend/x.mjs'"]])),
    /externo/,
  ));
test('feature consome contrato em vez de implementação nativa', () =>
  assert.throws(
    () =>
      analisar("import '../../platform/mobile/x'", {
        'platform/mobile/x': "import '@capacitor/core'",
      }),
    /plataforma/,
  ));
