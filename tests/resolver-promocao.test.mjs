import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validarOrigemRelease,
  execucaoElegivel,
  validarEvidencias,
  validarProtecao,
} from '../tools/publicacao/resolver-promocao.mjs';

function exemplo() {
  const repo = 'exemplo/cash';
  const versao = '1.2.0';
  const origem = { sha: 'a'.repeat(40), tree: { sha: 'b'.repeat(40) } };
  const integrado = {
    sha: 'c'.repeat(40),
    tree: origem.tree,
    parents: [{ sha: 'd'.repeat(40) }, { sha: origem.sha }],
  };
  const pr = {
    merged_at: '2026-12-14T22:00:00Z',
    merge_commit_sha: integrado.sha,
    base: { ref: 'master', sha: integrado.parents[0].sha, repo: { full_name: repo } },
    head: { ref: 'release/v' + versao, sha: origem.sha, repo: { full_name: repo } },
  };
  return { repo, versao, origem, integrado, pr, integradoEmMaster: true };
}

test('Promocao_QuandoMergeExato_DeveResolverRelease', () => {
  const dados = exemplo();
  const esperado = { ramo: dados.pr.head.ref, commit: dados.origem.sha };
  assert.deepEqual(validarOrigemRelease(dados), esperado);
  for (const alterar of [
    (d) => {
      d.pr.head.ref = 'develop';
    },
    (d) => {
      d.pr.head.repo.full_name = 'outro/cash';
    },
    (d) => {
      d.integrado.tree = { sha: 'e'.repeat(40) };
    },
    (d) => {
      d.integrado.parents.pop();
    },
    (d) => {
      d.pr.merge_commit_sha = 'f'.repeat(40);
    },
  ]) {
    const d = exemplo();
    alterar(d);
    assert.throws(() => validarOrigemRelease(d));
  }
});

test('Promocao_QuandoCDNaoComprovadoOuArtefatoExpirado_DeveRejeitar', () => {
  const { repo, origem, pr } = exemplo();
  const run = {
    id: 42,
    run_attempt: 1,
    status: 'completed',
    conclusion: 'success',
    path: '.github/workflows/cd-homologacao.yml',
    event: 'push',
    head_branch: pr.head.ref,
    head_sha: origem.sha,
    repository: { full_name: repo },
    head_repository: { full_name: repo },
    updated_at: '2026-12-14T21:00:00Z',
  };
  const limite = Date.parse(pr.merged_at);
  const contexto = { repo, ramo: pr.head.ref, commit: origem.sha, limite };
  assert.equal(execucaoElegivel(run, contexto), true);
  const tardia = { ...run, updated_at: '2026-12-15T00:00:00Z' };
  assert.equal(execucaoElegivel(tardia, contexto), false);
  const jobs = [
    { name: 'Validação da aplicação', conclusion: 'success' },
    {
      name: 'Publicação de homologação na Cloudflare',
      conclusion: 'success',
      steps: [
        'Conferir identidade do build promovido',
        'Arquivar galeria da release',
        'Verificar HTTPS e integridade dos arquivos publicados',
        'Arquivar recibo de homologação verificada',
      ].map((name) => ({ name, conclusion: 'success' })),
    },
  ];
  const prefixos = ['cash-cloudflare-', 'cash-homologacao-recibo-', 'cash-release-galeria-'];
  const artefatos = prefixos.map((prefixo) => ({
    name: prefixo + run.head_sha,
    expired: false,
    digest: 'sha256:' + 'a'.repeat(64),
    workflow_run: { id: run.id, head_sha: run.head_sha },
  }));
  assert.equal(validarEvidencias(run, jobs, artefatos), true);
  artefatos[2].expired = true;
  assert.equal(validarEvidencias(run, jobs, artefatos), false);
  assert.equal(validarEvidencias(run, jobs.slice(0, 1), artefatos), false);
});

test('Producao_QuandoSemRevisorOuRegraDeBranch_DeveBloquearAntesDoEnvironment', () => {
  const ambiente = {
    name: 'producao',
    protection_rules: [{ type: 'required_reviewers', reviewers: [{ type: 'User' }] }],
    deployment_branch_policy: { custom_branch_policies: true },
  };
  const politicas = [{ name: 'master', type: 'branch' }];
  assert.doesNotThrow(() => validarProtecao(ambiente, politicas));
  const semRevisores = { name: 'producao', protection_rules: [] };
  assert.throws(() => validarProtecao(semRevisores), /revisores/);
  assert.throws(() => validarProtecao(ambiente, []), /somente/);
  assert.throws(() => validarProtecao(ambiente, [{ name: '*', type: 'branch' }]), /somente/);
});
