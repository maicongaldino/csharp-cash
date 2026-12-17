import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  criarRecibo,
  criarReciboCd,
  validarPromocao,
} from '../tools/publicacao/recibo-homologacao.mjs';

function exemplo() {
  const ambiente = {
    GITHUB_SHA: 'a'.repeat(40),
    GITHUB_RUN_ID: '123',
    GITHUB_RUN_ATTEMPT: '2',
    GITHUB_REF: 'refs/heads/develop',
  };
  const metadados = {
    commit: ambiente.GITHUB_SHA,
    execucao: '123',
    tentativa: '1',
    compiladoEm: '2026-12-06T20:00:00Z',
  };
  const repositorio = 'exemplo/cash';
  const arvore = 'b'.repeat(40);
  const versao = '0.1.0';
  const manifestoSha256 = 'c'.repeat(64);
  const entrada = {
    ambiente,
    metadados,
    arvore,
    versao,
    manifestoSha256,
    endereco: 'https://csharp-cash-homologacao.baseweb.workers.dev',
    data: '2026-12-06T21:00:00Z',
  };
  const recibo = criarRecibo(entrada);
  const execucao = {
    id: 123,
    run_attempt: 2,
    status: 'completed',
    conclusion: 'success',
    head_branch: 'develop',
    event: 'push',
    path: '.github/workflows/ci.yml',
    repository: { full_name: repositorio },
    head_repository: { full_name: repositorio },
    head_sha: recibo.commit,
  };
  const jobs = [
    { name: 'Validação da aplicação', conclusion: 'success' },
    {
      name: 'Publicação de homologação na Cloudflare',
      conclusion: 'success',
      steps: [
        { name: 'Verificar HTTPS e integridade dos arquivos publicados', conclusion: 'success' },
        { name: 'Arquivar recibo de homologação verificada', conclusion: 'success' },
        { name: 'Conferir identidade do build promovido', conclusion: 'success' },
      ],
    },
    { name: 'Localizar candidato previamente aprovado', conclusion: 'success' },
  ];
  return {
    entrada,
    recibo,
    execucao,
    jobs,
    repositorio,
    arvore,
    versao,
    metadados,
    manifestoSha256,
  };
}

test('Recibo_QuandoHomologacaoVerificada_DevePermitirConferenciaDoMesmoCandidato', () => {
  const dados = exemplo();
  assert.doesNotThrow(() => validarPromocao(dados));
  assert.equal(dados.recibo.tentativaBuild, '1');
  assert.equal(dados.recibo.tentativa, '2');
});

test('Recibo_QuandoBuildNaoCorresponde_DeveRejeitarGeracao', () => {
  const { entrada } = exemplo();
  assert.throws(
    () => criarRecibo({ ...entrada, metadados: { ...entrada.metadados, commit: 'd'.repeat(40) } }),
    /diverge/i,
  );
  assert.throws(
    () =>
      criarRecibo({ ...entrada, ambiente: { ...entrada.ambiente, GITHUB_REF: 'refs/heads/main' } }),
    /inválida/i,
  );
});

test('Promocao_QuandoExecucaoNaoConfiavel_DeveRejeitar', () => {
  for (const alteracao of [
    { conclusion: 'failure' },
    { event: 'pull_request' },
    { head_branch: 'main' },
    { run_attempt: 3 },
    { head_repository: { full_name: 'outro/cash' } },
  ]) {
    const dados = exemplo();
    assert.throws(
      () => validarPromocao({ ...dados, execucao: { ...dados.execucao, ...alteracao } }),
      /execução/i,
    );
  }
});

test('Promocao_QuandoDeployIgnoradoOuVerificacaoFalha_DeveRejeitar', () => {
  const dados = exemplo();
  for (const conclusao of ['skipped', 'failure']) {
    const jobs = structuredClone(dados.jobs);
    jobs[1].steps[0].conclusion = conclusao;
    assert.throws(() => validarPromocao({ ...dados, jobs }), /publicação/i);
  }
});

test('Promocao_QuandoArvoreVersaoOuDigestDivergir_DeveRejeitar', () => {
  const dados = exemplo();
  for (const alteracao of [
    { arvore: 'd'.repeat(40) },
    { versao: '0.2.0' },
    { manifestoSha256: 'e'.repeat(64) },
    { metadados: { ...dados.metadados, tentativa: '2' } },
  ]) {
    assert.throws(() => validarPromocao({ ...dados, ...alteracao }), /difere/i);
  }
});

test('Homologacao_QuandoExecutar_DeveExigirGateExplicitoSemSuccessImplicito', () => {
  const workflow = readFileSync(
    new URL('../.github/workflows/cd-homologacao.yml', import.meta.url),
    'utf8',
  ).replaceAll('\r\n', '\n');
  const job = workflow.split('\n  publicar-homologacao-cloudflare:\n')[1];
  assert.ok(job, 'Job de homologação ausente.');
  const condicao = job
    .match(/    if: >-\n([\s\S]*?)\n    runs-on:/)?.[1]
    .trim()
    .replace(/\s+/g, ' ');
  const esperado = [
    '$' + '{{ !cancelled()',
    "needs.validar-aplicacao.result == 'success'",
    "needs.selecionar.outputs.elegivel == 'true'",
    "vars.CASH_DEPLOY_HOMOLOGACAO == 'true'",
    "(github.ref == 'refs/heads/develop' || startsWith(github.ref, 'refs/heads/release/v'))",
    "(github.event_name == 'push' || github.event_name == 'workflow_dispatch') }}",
  ].join(' && ');
  assert.equal(condicao, esperado, 'Preservar todos os gates da homologação.');
});

test('Homologacao_QuandoUsarEnvironment_DeveIsolarCredencialEImpedirSucessoSemDeploy', () => {
  const workflow = readFileSync(
    new URL('../.github/workflows/cd-homologacao.yml', import.meta.url),
    'utf8',
  ).replaceAll('\r\n', '\n');
  const [preflight, job] = workflow.split('\n  publicar-homologacao-cloudflare:\n');
  assert.match(preflight, /elegivel: \$\{\{ steps\.elegibilidade\.outputs\.publicar \}\}/);
  assert.match(preflight, /id: elegibilidade[\s\S]*?fluxo-release\.mjs homologacao/);
  assert.doesNotMatch(preflight, /CASH_TOKEN_HOMOLOGACAO_AMBIENTE|\n    environment:/);
  assert.match(job, /\n    environment:\n      name: homologacao\n      url:/);
  assert.match(job, /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CASH_TOKEN_HOMOLOGACAO_AMBIENTE \}\}/);
  assert.doesNotMatch(workflow, /CLOUDFLARE_API_TOKEN_HOMOLOGACAO/);
  assert.match(job, /id: final[\s\S]*?fluxo-release\.mjs homologacao/);
  assert.match(job, /Impedir sucesso de deployment[\s\S]*?exit 1/);
  assert.match(
    job,
    /Arquivar recibo de homologação verificada\n        if: steps\.final\.outputs\.publicar == 'true'/,
  );
});

test('ReciboCd_QuandoBuildDaPrPossuiShaDiferente_DevePreservarIdentidades', () => {
  const dados = exemplo();
  const metadados = { ...dados.metadados, commit: 'd'.repeat(40), execucao: '42' };
  const ambiente = {
    ...dados.entrada.ambiente,
    CASH_REUTILIZADO: 'true',
    CASH_COMMIT_BUILD: metadados.commit,
    CASH_EXECUCAO_BUILD: '42',
    CASH_TENTATIVA_BUILD: '1',
    CASH_PR_BUILD: '27',
  };
  const recibo = criarReciboCd({ ...dados.entrada, ambiente, metadados });
  assert.equal(recibo.esquema, 2);
  assert.equal(recibo.commit, ambiente.GITHUB_SHA);
  assert.equal(recibo.commitBuild, metadados.commit);
  assert.equal(recibo.execucaoBuild, '42');
  const execucao = { ...dados.execucao, path: '.github/workflows/cd-homologacao.yml' };
  assert.doesNotThrow(() => validarPromocao({ ...dados, recibo, metadados, execucao }));
  assert.throws(
    () => validarPromocao({ ...dados, recibo, metadados, execucao: dados.execucao }),
    /execução/i,
  );
  assert.throws(
    () =>
      validarPromocao({
        ...dados,
        recibo,
        metadados: { ...metadados, commit: 'e'.repeat(40) },
        execucao,
      }),
    /diverge/i,
  );
});

test('ReciboCd_QuandoFallback_DeveExigirBuildDaMesmaExecucao', () => {
  const dados = exemplo();
  const ambiente = { ...dados.entrada.ambiente, CASH_REUTILIZADO: 'false' };
  const metadados = { ...dados.metadados, tentativa: '2' };
  const recibo = criarReciboCd({ ...dados.entrada, ambiente, metadados });
  assert.equal(recibo.origemBuild, 'ci-completa');
  assert.equal(recibo.commitBuild, recibo.commit);
  assert.doesNotThrow(() =>
    validarPromocao({
      ...dados,
      recibo,
      metadados,
      execucao: { ...dados.execucao, path: '.github/workflows/cd-homologacao.yml' },
    }),
  );
  assert.throws(
    () => criarReciboCd({ ...dados.entrada, ambiente, metadados: dados.metadados }),
    /diverge/i,
  );
});

test('ReciboLegado_QuandoCamposNovosInjetados_DeveExigirIdentidadeOriginal', () => {
  const dados = exemplo();
  const recibo = { ...dados.recibo, commitBuild: 'd'.repeat(40), execucaoBuild: '42' };
  const metadados = {
    ...dados.metadados,
    commit: recibo.commitBuild,
    execucao: recibo.execucaoBuild,
  };
  assert.throws(() => validarPromocao({ ...dados, recibo, metadados }), /difere/i);
});
test('ReciboCd_QuandoConferenciaDeOrigemAusente_DeveRejeitar', () => {
  const dados = exemplo();
  const metadados = { ...dados.metadados, tentativa: '2' };
  const recibo = criarReciboCd({
    ...dados.entrada,
    ambiente: { ...dados.entrada.ambiente, CASH_REUTILIZADO: 'false' },
    metadados,
  });
  const execucao = { ...dados.execucao, path: '.github/workflows/cd-homologacao.yml' };
  for (const jobs of [
    dados.jobs.filter((job) => job.name !== 'Localizar candidato previamente aprovado'),
    dados.jobs.map((job) => ({
      ...job,
      steps: job.steps?.filter((step) => step.name !== 'Conferir identidade do build promovido'),
    })),
  ])
    assert.throws(
      () => validarPromocao({ ...dados, recibo, metadados, execucao, jobs }),
      /promoção/,
    );
});

test('ReciboRelease_QuandoBranchEIdentidadeConferem_DevePreservarOrigem', () => {
  const dados = exemplo();
  const ramo = 'release/v' + dados.versao;
  const metadados = { ...dados.metadados, tentativa: '2' };
  const recibo = criarReciboCd({
    ...dados.entrada,
    ambiente: {
      ...dados.entrada.ambiente,
      GITHUB_REF: 'refs/heads/' + ramo,
      CASH_REUTILIZADO: 'false',
    },
    metadados,
  });
  assert.equal(recibo.esquema, 3);
  assert.equal(recibo.ramo, ramo);
  const execucao = {
    ...dados.execucao,
    head_branch: ramo,
    path: '.github/workflows/cd-homologacao.yml',
  };
  assert.doesNotThrow(() => validarPromocao({ ...dados, recibo, execucao, metadados }));
  assert.throws(
    () =>
      validarPromocao({
        ...dados,
        recibo,
        execucao: { ...execucao, head_branch: 'develop' },
        metadados,
      }),
    /execução/i,
  );
  assert.throws(
    () =>
      validarPromocao({
        ...dados,
        recibo: { ...recibo, ramo: 'release/v9.9.9' },
        execucao,
        metadados,
      }),
    /recibo/i,
  );
});
