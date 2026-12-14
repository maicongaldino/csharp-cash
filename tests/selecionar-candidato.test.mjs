import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  validarOrigemPr,
  validarMetadadosSelecionados,
} from '../tools/publicacao/selecionar-candidato.mjs';

function exemplo() {
  const repo = 'exemplo/cash';
  const integrado = {
    sha: 'a'.repeat(40),
    tree: { sha: 'b'.repeat(40) },
    parents: [{ sha: 'c'.repeat(40) }],
  };
  const pr = {
    number: 27,
    merged_at: '2026-12-07T04:00:00Z',
    merge_commit_sha: integrado.sha,
    base: { ref: 'develop', repo: { full_name: repo } },
    head: { sha: 'd'.repeat(40), ref: 'bugfix/CASH-0053', repo: { full_name: repo } },
  };
  const build = {
    sha: 'e'.repeat(40),
    tree: integrado.tree,
    parents: [integrado.parents[0], { sha: pr.head.sha }],
  };
  const run = {
    id: 42,
    run_attempt: 1,
    event: 'pull_request',
    path: '.github/workflows/ci.yml',
    status: 'completed',
    conclusion: 'success',
    head_sha: pr.head.sha,
    head_branch: pr.head.ref,
    repository: { full_name: repo },
    head_repository: { full_name: repo },
    updated_at: '2026-12-07T03:59:00Z',
  };
  const jobs = [
    {
      name: 'Qualidade, build e testes funcionais',
      conclusion: 'success',
      steps: [{ name: 'Arquivar candidato Cloudflare', conclusion: 'success' }],
    },
    { name: 'Validação da aplicação', conclusion: 'success' },
  ];
  const artefato = {
    id: 123,
    expired: false,
    name: 'cash-cloudflare-' + build.sha,
    digest: 'sha256:' + 'f'.repeat(64),
    workflow_run: { id: run.id, head_sha: pr.head.sha },
  };
  return { repo, integrado, pr, build, run, jobs, artefato };
}

test('PromocaoPr_QuandoSquashMantemArvore_DevePermitirMesmoBuild', () => {
  const d = exemplo();
  const origem = validarOrigemPr(d);
  assert.deepEqual(origem, { commit: d.build.sha, execucao: '42', tentativa: '1', pr: '27' });
  assert.notEqual(origem.commit, d.integrado.sha);
  validarMetadadosSelecionados({ ...origem, compiladoEm: '2026-12-07T03:58:00Z' }, origem);
});

test('PromocaoPr_QuandoArvoreOuPaisDivergem_DeveRejeitar', () => {
  for (const alterar of [
    (d) => {
      d.build.tree = { sha: 'f'.repeat(40) };
    },
    (d) => {
      d.build.parents = [{ sha: 'f'.repeat(40) }, d.build.parents[1]];
    },
  ]) {
    const d = exemplo();
    alterar(d);
    assert.throws(() => validarOrigemPr(d), /Árvore/);
  }
});

test('PromocaoPr_QuandoOrigemNaoComprovada_DeveRejeitar', () => {
  for (const alterar of [
    (d) => {
      d.pr.merged_at = null;
    },
    (d) => {
      d.pr.base.ref = 'master';
    },
    (d) => {
      d.pr.head.repo.full_name = 'outro/cash';
    },
    (d) => {
      d.run.conclusion = 'failure';
    },
    (d) => {
      d.run.updated_at = '2026-12-07T04:01:00Z';
    },
    (d) => {
      d.run.head_sha = 'f'.repeat(40);
    },
    (d) => {
      d.run.path = '.github/workflows/outra.yml';
    },
    (d) => {
      d.jobs[1].conclusion = 'failure';
    },
    (d) => {
      d.jobs[0].steps[0].conclusion = 'skipped';
    },
    (d) => {
      d.artefato.expired = true;
    },
    (d) => {
      d.artefato.digest = '';
    },
    (d) => {
      d.artefato.workflow_run.id = 99;
    },
  ]) {
    const d = exemplo();
    alterar(d);
    assert.throws(() => validarOrigemPr(d));
  }
});

test('PromocaoPr_QuandoMetadadosDivergem_DeveRejeitar', () => {
  const origem = validarOrigemPr(exemplo());
  assert.throws(
    () =>
      validarMetadadosSelecionados(
        { ...origem, tentativa: '2', compiladoEm: '2026-12-07T03:58:00Z' },
        origem,
      ),
    /Metadados/,
  );
});

test('CD_QuandoCandidatoNaoComprovado_DeveExigirCICompleta', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const cd = readFileSync(
    new URL('../.github/workflows/cd-homologacao.yml', import.meta.url),
    'utf8',
  );
  assert.ok(!ci.includes('  push:') && !ci.includes('publicar-homologacao-cloudflare:'));
  assert.ok(ci.includes('  workflow_call:'));
  assert.ok(cd.includes('uses: ./.github/workflows/ci.yml'));
  assert.ok(cd.includes('test "$CI" = success') && cd.includes('test "$SELECAO" = success'));
  assert.ok(cd.includes("needs.validar-aplicacao.result == 'success'"));
  assert.ok(
    cd.indexOf('Conferir identidade do build promovido') <
      cd.indexOf('Publicar arquivos estáticos em workers.dev'),
  );
});
