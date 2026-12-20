import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decidirValidacoes } from '../tools/publicacao/politica-ci.mjs';

const pr = (arquivos, destino = 'develop') =>
  decidirValidacoes({ evento: 'pull_request', destino, arquivos });

test('CI_QuandoDocumentacaoOuRegraDeNegocio_DeveEvitarCapturasEDryRunProducao', () => {
  assert.deepEqual(pr(['brain/INDEX.md', 'src/app/core/persistence/sqlite/sqlite.service.ts']), {
    capturas: false,
    producao: false,
  });
});
test('CI_QuandoInterfaceMuda_DeveGerarCapturas', () => {
  for (const arquivo of [
    'src/app/a.component.ts',
    'src/app/a.page.ts',
    'src/app/a.html',
    'src/styles.css',
    'src/styles/layout.css',
    'src/app/a.component.css',
    'public/logo.svg',
    'package-lock.json',
    '.postcssrc.json',
  ]) {
    assert.equal(pr([arquivo]).capturas, true, arquivo);
  }
});
test('CI_QuandoInfraestruturaMuda_DeveValidarProducaoSemCapturas', () => {
  assert.deepEqual(pr(['.github/workflows/ci.yml', 'tools/publicacao/wrangler/producao.jsonc']), {
    capturas: false,
    producao: true,
  });
});
test('CI_QuandoReleaseOuBaseIndisponivel_DeveValidarConservadoramente', () => {
  assert.deepEqual(pr([], 'master'), { capturas: true, producao: true });
  assert.deepEqual(pr(null), { capturas: true, producao: true });
  assert.deepEqual(decidirValidacoes({ evento: 'push', arquivos: null }), {
    capturas: false,
    producao: true,
  });
});
test('CI_QuandoPush_DeveEvitarRepetirCapturasDaPR', () => {
  assert.deepEqual(decidirValidacoes({ evento: 'push', arquivos: ['src/styles.css'] }), {
    capturas: false,
    producao: false,
  });
});
test('CI_QuandoManual_DeveRespeitarCapturasSolicitadas', () => {
  assert.deepEqual(
    decidirValidacoes({ evento: 'workflow_dispatch', arquivos: null, solicitarCapturas: true }),
    { capturas: true, producao: true },
  );
  assert.deepEqual(decidirValidacoes({ evento: 'workflow_dispatch', arquivos: null }), {
    capturas: false,
    producao: true,
  });
});
test('CI_QuandoCapturasDesabilitadas_DeveManterDemonstracaoObrigatoriaAntesDoArtefato', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const runner = readFileSync(
    new URL('../frontend/tools/testes/executar-aplicacao.mjs', import.meta.url),
    'utf8',
  );
  const demonstracao = readFileSync(
    new URL('../frontend/tools/testes/executar-demonstracao.mjs', import.meta.url),
    'utf8',
  );
  assert.ok(ci.includes('npm --prefix frontend run demo:capturas -- --sem-capturas'));
  assert.ok(
    ci.indexOf('Validar interface com dados fictícios') <
      ci.indexOf('Arquivar candidato Cloudflare'),
  );
  assert.ok(
    ci.includes('needs: [validar-build, validar-backend]') &&
      ci.includes('test "$BACKEND" = success'),
  );
  assert.ok(ci.includes('test "$BUILD" = success'));
  assert.equal((demonstracao.match(/Page\.captureScreenshot/g) ?? []).length, 1);
  assert.ok(demonstracao.includes('if (!capturas) return;'));
  assert.ok(
    runner.includes(
      "const gerarCapturas = demonstracao && !process.argv.includes('--sem-capturas');",
    ),
  );
});

test('CI_QuandoValidarCandidato_DeveConferirManifestoAntesDoDryRunETestarTodosOsCenarios', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const runner = readFileSync(
    new URL('../frontend/tools/testes/executar-aplicacao.mjs', import.meta.url),
    'utf8',
  );
  const demonstracao = readFileSync(
    new URL('../frontend/tools/testes/executar-demonstracao.mjs', import.meta.url),
    'utf8',
  );
  assert.ok(
    ci.indexOf('integridade-candidato.mjs gerar frontend/dist') <
      ci.indexOf('wrangler deploy --config wrangler.jsonc --dry-run'),
  );
  assert.ok(
    ci.indexOf('integridade-candidato.mjs verificar frontend/dist') >
      ci.indexOf('Validar interface com dados fictícios'),
  );
  assert.ok(demonstracao.includes('await aguardarLayoutEstavel(primeiro, rota'));
  assert.ok(demonstracao.includes('assert.equal(combinacoesDemonstracao, 144'));
  const jornadas = readFileSync(
    new URL('../frontend/tools/testes/executar-jornadas.mjs', import.meta.url),
    'utf8',
  );
  assert.ok(
    ![runner, demonstracao, jornadas].some((arquivo) => arquivo.includes('await aguardar(700)')),
  );
});

test('Frontend aciona capturas e validação de produção', () => {
  const resultado = decidirValidacoes({
    evento: 'pull_request',
    destino: 'develop',
    arquivos: [
      'frontend/src/app/a.component.ts',
      'frontend/tools/publicacao/wrangler/producao.jsonc',
    ],
  });
  assert.ok(resultado.capturas && resultado.producao);
});
