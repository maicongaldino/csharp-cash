import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verificarManifesto } from './integridade-candidato.mjs';
import { validarPwaCandidato } from './validar-pwa-candidato.mjs';
import { validarPromocao } from './recibo-homologacao.mjs';
import { triarRollbackGit } from './validar-rollback.mjs';

const sha = /^[a-f0-9]{40}$/;
const inteiro = /^[1-9]\d*$/;
const repoValido = /^[\w.-]+\/[\w.-]+$/;
const exigir = (condicao, mensagem) => {
  if (!condicao) throw new Error(mensagem);
};
const git = (diretorio, ...args) =>
  execFileSync('git', args, { cwd: diretorio, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trim();

/** Vincula identidade imutável de build à fonte integrada, sem substituir metadados. */
export function validarVinculoHomologado(dados, diretorio = process.cwd()) {
  const { recibo, metadados, build, integrado } = dados;
  exigir(recibo?.esquema === 2 && sha.test(recibo.commit ?? '') &&
    sha.test(recibo.commitBuild ?? ''), 'Recibo CD esquema 2 obrigatório.');
  exigir(git(diretorio, 'rev-parse', '--is-shallow-repository') === 'false' &&
    !git(diretorio, 'for-each-ref', 'refs/replace'), 'Histórico incompleto ou substituído.');
  const arvore = git(diretorio, 'rev-parse', recibo.commit + '^{tree}');
  const versao = JSON.parse(git(diretorio, 'show', recibo.commit + ':package.json')).version;
  validarPromocao({ ...dados, arvore, versao });
  exigir(integrado?.sha === recibo.commit && integrado.tree?.sha === arvore &&
    build?.sha === metadados.commit && build.tree?.sha === arvore,
    'Árvore Git do build ou da integração diverge do recibo.');
  if (recibo.origemBuild === 'pr') {
    exigir(build.parents?.length === 2 && integrado.parents?.length === 1 &&
      build.parents[0].sha === integrado.parents[0].sha &&
      build.parents[1].sha === dados.pr?.head?.sha &&
      dados.pr?.merged_at && String(dados.pr.number) === recibo.prBuild &&
      dados.pr.merge_commit_sha === integrado.sha && dados.pr.base?.ref === 'develop' &&
      dados.pr.base?.repo?.full_name === dados.repositorio &&
      dados.pr.head?.repo?.full_name === dados.repositorio,
      'Origem da PR integrada não comprovada.');
  }
  return recibo.commit;
}

export function triarHomologacoes(atual, anterior, diretorio = process.cwd()) {
  exigir(atual.repositorio === anterior.repositorio &&
    atual.recibo?.endereco === anterior.recibo?.endereco &&
    Number.isFinite(Date.parse(atual.recibo?.verificadoEm)) &&
    Number.isFinite(Date.parse(anterior.recibo?.verificadoEm)) &&
    Date.parse(atual.recibo.verificadoEm) > Date.parse(anterior.recibo.verificadoEm),
    'Homologações devem pertencer à mesma origem e estar em ordem temporal.');
  const origem = validarVinculoHomologado(atual, diretorio);
  const destino = validarVinculoHomologado(anterior, diretorio);
  return triarRollbackGit(origem, destino, diretorio);
}

const gh = (...args) => execFileSync('gh', args, {
  encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024,
  stdio: ['ignore', 'pipe', 'pipe'],
});
const api = (path) => JSON.parse(gh('api', '--hostname', 'github.com', path));
const json = async (path) => JSON.parse(await readFile(path, 'utf8'));

async function obterHomologacao(repositorio, id, pasta) {
  const base = 'repos/' + repositorio;
  const caminhoRun = base + '/actions/runs/' + id;
  const run = api(caminhoRun);
  exigir(String(run.id) === id && sha.test(run.head_sha ?? '') &&
    inteiro.test(run.run_attempt ?? '') && run.repository?.full_name === repositorio &&
    run.status === 'completed' && run.conclusion === 'success' &&
    run.head_branch === 'develop' &&
    run.path?.split('@')[0] === '.github/workflows/cd-homologacao.yml',
    'Execução de CD inválida.');
  const nomes = ['cash-homologacao-recibo-', 'cash-cloudflare-'].map(p => p + run.head_sha);
  const inventario = api(caminhoRun + '/artifacts?per_page=100');
  exigir(inventario.total_count === inventario.artifacts?.length, 'Inventário de artefatos incompleto.');
  for (const nome of nomes) {
    const encontrados = inventario.artifacts.filter(a => a.name === nome);
    exigir(encontrados.length === 1 && encontrados[0].expired === false &&
      encontrados[0].workflow_run?.id === run.id &&
      /^sha256:[a-f0-9]{64}$/.test(encontrados[0].digest ?? ''),
      'Artefato do CD ausente, expirado ou ambíguo.');
    // Download direto do GitHub, sem aceitar recibos fornecidos pelo operador.
    gh('run', 'download', id, '--repo', 'github.com/' + repositorio, '--name', nome, '--dir', pasta);
  }
  const recibo = await json(join(pasta, 'cash-recibo.json'));
  exigir(recibo.commit === run.head_sha && recibo.execucao === id &&
    recibo.tentativa === String(run.run_attempt) && sha.test(recibo.commitBuild ?? ''),
    'Recibo não pertence à execução selecionada.');
  const app = join(pasta, 'csharp-cash');
  const manifesto = join(pasta, 'SHA256SUMS.txt');
  await verificarManifesto(app, manifesto);
  await validarPwaCandidato(app);
  const metadados = await json(join(app, 'metadados-build.json'));
  const manifestoSha256 = createHash('sha256').update(await readFile(manifesto)).digest('hex');
  const respostaJobs = api(caminhoRun + '/attempts/' + run.run_attempt + '/jobs?per_page=100');
  exigir(respostaJobs.total_count === respostaJobs.jobs?.length, 'Inventário de jobs incompleto.');
  const integrado = api(base + '/git/commits/' + recibo.commit);
  const build = api(base + '/git/commits/' + recibo.commitBuild);
  let pr;
  if (recibo.origemBuild === 'pr') {
    exigir(inteiro.test(recibo.prBuild ?? ''), 'Identificador de PR inválido.');
    pr = api(base + '/pulls/' + recibo.prBuild);
  }
  return { recibo, execucao: run, jobs: respostaJobs.jobs, repositorio, metadados,
    manifestoSha256, integrado, build, pr };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [repositorio, idAtual, idAnterior] = process.argv.slice(2);
  exigir(process.argv.length === 5 && repoValido.test(repositorio ?? '') &&
    inteiro.test(idAtual ?? '') && inteiro.test(idAnterior ?? '') && idAtual !== idAnterior,
    'Uso: node tools/publicacao/triar-rollback-homologado.mjs OWNER/REPO CD_ATUAL CD_ANTERIOR');
  const pastaAtual = await mkdtemp(join(tmpdir(), 'cash-rollback-atual-'));
  try {
    const pastaAnterior = await mkdtemp(join(tmpdir(), 'cash-rollback-anterior-'));
    try {
      const atual = await obterHomologacao(repositorio, idAtual, pastaAtual);
      const anterior = await obterHomologacao(repositorio, idAnterior, pastaAnterior);
      console.log(triarHomologacoes(atual, anterior));
      console.log('Triagem somente leitura; não comprova ensaio em navegador nem autoriza deploy.');
    } finally {
      await rm(pastaAnterior, { recursive: true, force: true });
    }
  } catch (erro) {
    // Não expor saída de gh, caminhos privados, URLs assinadas ou credenciais.
    console.error('Triagem bloqueada: ' + (erro.code ?? erro.name ?? 'Error'));
    process.exitCode = 1;
  } finally {
    await rm(pastaAtual, { recursive: true, force: true });
  }
}
