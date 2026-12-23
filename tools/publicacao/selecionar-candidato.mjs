import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdtemp, rm, rename, appendFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verificarManifesto } from './integridade-candidato.mjs';
import { validarPwaCandidato } from '../../frontend/tools/publicacao/validar-pwa-candidato.mjs';
import { ramoHomologacao } from './fluxo-release.mjs';

const sha = /^[a-f0-9]{40}$/;
const inteiro = /^[1-9]\d*$/;
const digest = /^sha256:[a-f0-9]{64}$/;
class CandidatoNaoComprovado extends Error {}
const exigir = (condicao, mensagem) => {
  if (!condicao) throw new CandidatoNaoComprovado(mensagem);
};

export function validarOrigemPr({
  pr,
  run,
  jobs,
  artefato,
  build,
  integrado,
  repo,
  destino = 'develop',
}) {
  exigir(
    pr?.merged_at &&
      pr.merge_commit_sha === integrado.sha &&
      ramoHomologacao(destino) &&
      pr.base?.ref === destino &&
      pr.base?.repo?.full_name === repo &&
      pr.head?.repo?.full_name === repo &&
      inteiro.test(pr.number),
    'PR integrada não comprovada.',
  );
  exigir(
    run?.event === 'pull_request' &&
      run.path?.split('@')[0] === '.github/workflows/ci.yml' &&
      run.status === 'completed' &&
      run.conclusion === 'success' &&
      run.head_sha === pr.head.sha &&
      run.head_branch === pr.head.ref &&
      run.repository?.full_name === repo &&
      run.head_repository?.full_name === repo &&
      inteiro.test(run.id) &&
      inteiro.test(run.run_attempt) &&
      Number.isFinite(Date.parse(run.updated_at)) &&
      Date.parse(run.updated_at) <= Date.parse(pr.merged_at),
    'Execução aprovada da PR não comprovada.',
  );
  const qualidade = jobs.find((job) => job.name === 'Qualidade, build e testes funcionais');
  exigir(
    qualidade?.conclusion === 'success' &&
      qualidade.steps?.some(
        (step) => step.name === 'Arquivar candidato Cloudflare' && step.conclusion === 'success',
      ) &&
      jobs.some((job) => job.name === 'Validação da aplicação' && job.conclusion === 'success'),
    'Checks ou arquivamento do candidato não aprovados.',
  );
  exigir(
    artefato?.expired === false &&
      inteiro.test(artefato.id) &&
      artefato.workflow_run?.id === run.id &&
      artefato.workflow_run?.head_sha === pr.head.sha &&
      digest.test(artefato.digest ?? '') &&
      artefato.name === 'cash-cloudflare-' + build.sha,
    'Artefato não pertence à execução aprovada.',
  );
  exigir(
    sha.test(build.sha) &&
      sha.test(integrado.sha) &&
      sha.test(integrado.tree?.sha) &&
      build.tree?.sha === integrado.tree.sha &&
      build.parents?.length === 2 &&
      build.parents[0].sha === integrado.parents?.[0]?.sha &&
      build.parents[1].sha === pr.head.sha,
    'Árvore ou ancestralidade do build difere da integração.',
  );
  return {
    commit: build.sha,
    execucao: String(run.id),
    tentativa: String(run.run_attempt),
    pr: String(pr.number),
  };
}

export function validarMetadadosSelecionados(meta, origem) {
  exigir(
    meta.commit === origem.commit &&
      meta.execucao === origem.execucao &&
      meta.tentativa === origem.tentativa &&
      Number.isFinite(Date.parse(meta.compiladoEm)),
    'Metadados não correspondem à execução aprovada.',
  );
}

function gh(caminho, binario = false) {
  return execFileSync('gh', ['api', caminho], {
    encoding: binario ? undefined : 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 30000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

const api = (caminho) => JSON.parse(gh(caminho));

async function extrairArquivo(bytes, pasta) {
  const zip = join(pasta, 'candidato.zip');
  const destino = join(pasta, 'dist');
  await writeFile(zip, bytes, { flag: 'wx' });
  execFileSync(
    'python3',
    [
      '-c',
      [
        'import sys, stat, zipfile',
        'from pathlib import PurePosixPath',
        'with zipfile.ZipFile(sys.argv[1]) as z:',
        '    itens = z.infolist()',
        '    if len(itens) > 10000 or sum(i.file_size for i in itens) > 200*1024*1024: raise ValueError("ZIP excede limites")',
        '    nomes = set()',
        '    for i in itens:',
        '        nome = i.filename',
        '        p = PurePosixPath(nome)',
        '        if p.is_absolute() or ".." in p.parts or "\\\\" in nome or nome in nomes: raise ValueError("Caminho ZIP inválido")',
        '        if not (nome == "SHA256SUMS.txt" or nome.startswith("csharp-cash/")): raise ValueError("Entrada ZIP inesperada")',
        '        tipo = stat.S_IFMT(i.external_attr >> 16)',
        '        if tipo not in (0, stat.S_IFREG, stat.S_IFDIR): raise ValueError("Entrada ZIP não regular")',
        '        nomes.add(nome)',
        '    z.extractall(sys.argv[2])',
      ].join('\n'),
      zip,
      destino,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  return destino;
}

async function selecionar() {
  const repo = process.env.GITHUB_REPOSITORY;
  const commit = process.env.GITHUB_SHA;
  const destino = process.env.GITHUB_REF_NAME;
  exigir(
    /^[\w.-]+\/[\w.-]+$/.test(repo ?? '') &&
      sha.test(commit ?? '') &&
      ramoHomologacao(destino) &&
      process.env.GITHUB_REF === 'refs/heads/' + destino,
    'Contexto de promoção inválido.',
  );
  const raiz = 'repos/' + repo;
  const integrado = api(raiz + '/git/commits/' + commit);
  const prs = api(raiz + '/commits/' + commit + '/pulls?per_page=100');
  const pr = prs.find(
    (item) =>
      item.merge_commit_sha === commit &&
      item.merged_at &&
      item.base?.ref === destino &&
      item.base?.repo?.full_name === repo &&
      item.head?.repo?.full_name === repo,
  );
  exigir(pr && sha.test(pr.head.sha), 'Nenhuma PR integrada correspondente.');
  const runs = api(
    raiz +
      '/actions/workflows/ci.yml/runs?event=pull_request&head_sha=' +
      pr.head.sha +
      '&status=success&per_page=100',
  ).workflow_runs;
  const run = runs.find(
    (item) =>
      item.head_sha === pr.head.sha &&
      item.status === 'completed' &&
      item.conclusion === 'success' &&
      Date.parse(item.updated_at) <= Date.parse(pr.merged_at),
  );
  exigir(
    run && inteiro.test(run.id) && inteiro.test(run.run_attempt),
    'Nenhuma CI aprovada antes do merge.',
  );
  const jobs = api(
    raiz + '/actions/runs/' + run.id + '/attempts/' + run.run_attempt + '/jobs?per_page=100',
  ).jobs;
  const artefatos = api(raiz + '/actions/runs/' + run.id + '/artifacts?per_page=100').artifacts;
  const artefato = artefatos.find(
    (item) => /^cash-cloudflare-[a-f0-9]{40}$/.test(item.name) && item.expired === false,
  );
  exigir(artefato && inteiro.test(artefato.id), 'Candidato aprovado indisponível.');
  const build = api(raiz + '/git/commits/' + artefato.name.slice('cash-cloudflare-'.length));
  const origem = validarOrigemPr({ pr, run, jobs, artefato, build, integrado, repo, destino });
  const bytes = gh(raiz + '/actions/artifacts/' + artefato.id + '/zip', true);
  exigir(
    'sha256:' + createHash('sha256').update(bytes).digest('hex') === artefato.digest,
    'Digest do ZIP diverge da API.',
  );
  const temp = await mkdtemp(join(process.env.RUNNER_TEMP, 'cash-promover-'));
  try {
    const dist = await extrairArquivo(bytes, temp);
    const app = join(dist, 'csharp-cash');
    await verificarManifesto(app, join(dist, 'SHA256SUMS.txt'));
    await validarPwaCandidato(app);
    validarMetadadosSelecionados(
      JSON.parse(await readFile(join(app, 'metadados-build.json'), 'utf8')),
      origem,
    );
    exigir(!existsSync(resolve('dist')), 'Destino de promoção já existe.');
    await rename(dist, resolve('dist'));
    return origem;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let origem;
  try {
    origem = await selecionar();
  } catch (erro) {
    // Nunca imprimir resposta de API, URL assinada ou credencial.
    console.log('Candidato anterior indisponível ou não comprovado; executar CI completa.');
    console.log(
      'Motivo: ' +
        (erro instanceof CandidatoNaoComprovado
          ? erro.message
          : 'falha técnica na conferência (' + (erro.code ?? erro.name ?? 'Error') + ')'),
    );
  }
  const dados = origem ? { reutilizado: 'true', ...origem } : { reutilizado: 'false' };
  await appendFile(
    process.env.GITHUB_OUTPUT,
    Object.entries(dados)
      .map(([k, v]) => k + '=' + v)
      .join('\n') + '\n',
  );
  if (origem)
    console.log(
      'PR #' +
        origem.pr +
        ', CI ' +
        origem.execucao +
        ', build ' +
        origem.commit +
        ': candidato validado sem recompilar.',
    );
}
