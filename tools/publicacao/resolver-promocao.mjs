import { manifestosLocais } from './manifestos.mjs';
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as esperar } from 'node:timers/promises';
import { ramoRelease } from './fluxo-release.mjs';

const sha = /^[a-f0-9]{40}$/;
const inteiro = /^[1-9]\d*$/;
const digest = /^sha256:[a-f0-9]{64}$/;
const workflowCd = '.github/workflows/cd-homologacao.yml';

export function validarOrigemRelease({ pr, integrado, origem, repo, versao, integradoEmMaster }) {
  if (
    pr?.base?.ref !== 'master' ||
    pr.base.repo?.full_name !== repo ||
    pr.head?.repo?.full_name !== repo ||
    !ramoRelease(pr.head.ref) ||
    pr.head.ref !== 'release/v' + versao ||
    !sha.test(origem?.sha) ||
    pr.head.sha !== origem.sha ||
    !sha.test(integrado?.tree?.sha) ||
    integrado.tree.sha !== origem.tree?.sha ||
    integrado.parents?.length !== 2 ||
    integrado.parents[1].sha !== origem.sha ||
    pr.base.sha !== integrado.parents[0].sha
  ) {
    throw new Error('Promoção exige release interna, merge commit e árvore idêntica.');
  }
  if (integradoEmMaster && (!pr.merged_at || pr.merge_commit_sha !== integrado.sha)) {
    throw new Error('PR de promoção integrada não comprovada.');
  }
  return { ramo: pr.head.ref, commit: origem.sha };
}

export function execucaoElegivel(run, { repo, ramo, commit, limite }) {
  return (
    run?.status === 'completed' &&
    run.conclusion === 'success' &&
    run.path?.split('@')[0] === workflowCd &&
    ['push', 'workflow_dispatch'].includes(run.event) &&
    run.head_branch === ramo &&
    run.head_sha === commit &&
    run.repository?.full_name === repo &&
    run.head_repository?.full_name === repo &&
    inteiro.test(run.id) &&
    inteiro.test(run.run_attempt) &&
    Number.isFinite(Date.parse(run.updated_at)) &&
    Date.parse(run.updated_at) <= limite
  );
}

export function validarEvidencias(run, jobs, artefatos) {
  const deploy = jobs.find((job) => job.name === 'Publicação de homologação na Cloudflare');
  const passos = [
    'Conferir identidade do build promovido',
    'Arquivar galeria da release',
    'Verificar HTTPS e integridade dos arquivos publicados',
    'Arquivar recibo de homologação verificada',
  ];
  if (
    !jobs.some((job) => job.name === 'Validação da aplicação' && job.conclusion === 'success') ||
    deploy?.conclusion !== 'success' ||
    !passos.every((nome) =>
      deploy.steps?.some((step) => step.name === nome && step.conclusion === 'success'),
    )
  ) {
    return false;
  }
  const prefixos = ['cash-cloudflare-', 'cash-homologacao-recibo-', 'cash-release-galeria-'];
  return prefixos.every((prefixo) => {
    const itens = artefatos.filter((item) => item.name === prefixo + run.head_sha);
    return (
      itens.length === 1 &&
      itens[0].expired === false &&
      digest.test(itens[0].digest ?? '') &&
      itens[0].workflow_run?.id === run.id &&
      itens[0].workflow_run?.head_sha === run.head_sha
    );
  });
}

export function validarProtecao(ambiente, politicas) {
  if (
    ambiente?.name !== 'producao' ||
    !ambiente.protection_rules?.some(
      (regra) => regra.type === 'required_reviewers' && regra.reviewers?.length > 0,
    )
  ) {
    throw new Error('Environment producao sem revisores obrigatórios; publicação bloqueada.');
  }
  if (
    ambiente.deployment_branch_policy?.custom_branch_policies !== true ||
    politicas?.length !== 1 ||
    politicas[0].name !== 'master' ||
    politicas[0].type !== 'branch'
  ) {
    throw new Error('Environment producao deve permitir somente a branch master.');
  }
}

function api(caminho) {
  return JSON.parse(
    execFileSync('gh', ['api', caminho], {
      encoding: 'utf8',
      timeout: 30000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  );
}

function conferirProtecao(raiz) {
  const ambiente = api(raiz + '/environments/producao');
  const politicas = api(raiz + '/environments/producao/deployment-branch-policies');
  validarProtecao(ambiente, politicas.branch_policies);
}

function contexto() {
  const repo = process.env.GITHUB_REPOSITORY;
  const commit = process.env.GITHUB_SHA;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '') || !sha.test(commit ?? '')) {
    throw new Error('Contexto GitHub inválido.');
  }
  return { repo, commit, raiz: 'repos/' + repo };
}

function ponta(raiz, commit) {
  if (api(raiz + '/git/ref/heads/master').object.sha !== commit) {
    throw new Error('Candidata obsoleta: a master avançou.');
  }
}

function localizar({ raiz, repo, ramo, commit, limite }) {
  const consulta = new URLSearchParams({ branch: ramo, head_sha: commit, per_page: '100' });
  const runs = api(raiz + '/actions/workflows/cd-homologacao.yml/runs?' + consulta).workflow_runs;
  const elegiveis = runs
    .filter((run) => execucaoElegivel(run, { repo, ramo, commit, limite }))
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at) || b.id - a.id);
  for (const run of elegiveis) {
    const jobs = api(
      raiz + '/actions/runs/' + run.id + '/attempts/' + run.run_attempt + '/jobs?per_page=100',
    );
    const artefatos = api(raiz + '/actions/runs/' + run.id + '/artifacts?per_page=100').artifacts;
    if (validarEvidencias(run, jobs.jobs, artefatos)) return { run, jobs };
  }
  return null;
}

async function conferirCodeQL(raiz, commit) {
  for (let i = 0; i < 20; i++) {
    const runs = api(raiz + '/actions/runs?head_sha=' + commit + '&per_page=100').workflow_runs;
    const codeql = runs.filter(
      (run) =>
        run.path === 'dynamic/github-code-scanning/codeql' &&
        run.head_sha === commit &&
        run.head_branch === 'master',
    );
    if (codeql.some((run) => run.status === 'completed' && run.conclusion !== 'success')) {
      throw new Error('CodeQL da master não aprovado.');
    }
    if (codeql.some((run) => run.status === 'completed' && run.conclusion === 'success')) return;
    await esperar(15000);
  }
  throw new Error('CodeQL da master não comprovado dentro do limite.');
}

async function executar() {
  const { repo, raiz, commit } = contexto();
  const modo = process.argv[2];
  if (modo === 'protecao') {
    conferirProtecao(raiz);
    return;
  }
  if (modo === 'ponta') {
    ponta(raiz, commit);
    conferirProtecao(raiz);
    await conferirCodeQL(raiz, commit);
    return;
  }
  if (!['pr', 'master'].includes(modo)) throw new Error('Modo de promoção inválido.');
  const versao = manifestosLocais().pacote.version;
  const integrado = api(raiz + '/git/commits/' + commit);
  let pr;
  if (modo === 'pr') {
    pr = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')).pull_request;
  } else {
    if (process.env.GITHUB_REF !== 'refs/heads/master') throw new Error('Branch não autorizada.');
    ponta(raiz, commit);
    const prs = api(raiz + '/commits/' + commit + '/pulls?per_page=100').filter(
      (item) => item.merge_commit_sha === commit && item.merged_at && item.base?.ref === 'master',
    );
    if (prs.length !== 1) throw new Error('Origem da promoção ambígua.');
    pr = prs[0];
  }
  if (!sha.test(pr?.head?.sha ?? '')) throw new Error('SHA de release ausente.');
  const origem = api(raiz + '/git/commits/' + pr.head.sha);
  const identidade = validarOrigemRelease({
    pr,
    integrado,
    origem,
    repo,
    versao,
    integradoEmMaster: modo === 'master',
  });
  if (modo === 'pr') {
    ponta(raiz, integrado.parents[0].sha);
    const atual = api(raiz + '/git/ref/heads/' + identidade.ramo).object.sha;
    if (atual !== identidade.commit) throw new Error('A branch de release avançou.');
  }
  const limite = modo === 'master' ? Date.parse(pr.merged_at) : Date.now();
  let evidencias;
  for (let i = 0; i < (modo === 'pr' ? 30 : 1); i++) {
    evidencias = localizar({
      raiz,
      repo,
      ...identidade,
      limite: modo === 'pr' ? Date.now() : limite,
    });
    if (evidencias) break;
    if (modo === 'pr') await esperar(10000);
  }
  if (!evidencias) {
    throw new Error('Homologação da release sem recibo, galeria ou artefato elegível.');
  }
  if (modo === 'pr') {
    ponta(raiz, integrado.parents[0].sha);
    const atual = api(raiz + '/git/ref/heads/' + identidade.ramo).object.sha;
    if (atual !== identidade.commit) throw new Error('A branch de release avançou.');
  }
  const { run, jobs } = evidencias;
  writeFileSync(join(process.env.RUNNER_TEMP, 'cash-execucao.json'), JSON.stringify(run));
  writeFileSync(join(process.env.RUNNER_TEMP, 'cash-jobs.json'), JSON.stringify(jobs));
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    'sha=' + identidade.commit + '\nexecucao=' + run.id + '\n',
  );
  console.log('Release ' + versao + ', CD ' + run.id + ', commit ' + identidade.commit);
  if (modo === 'master') await conferirCodeQL(raiz, commit);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await executar();
}
