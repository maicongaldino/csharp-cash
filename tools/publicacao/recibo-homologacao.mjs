import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verificarManifesto } from './integridade-candidato.mjs';

const sha = /^[a-f0-9]{40}$/;
const digest = /^[a-f0-9]{64}$/;
const inteiro = /^[1-9]\d*$/;
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const falhar = (motivo) => { throw new Error(motivo); };

export function criarRecibo({ ambiente, metadados, arvore, versao, manifestoSha256, endereco, data }) {
  const { GITHUB_SHA: commit, GITHUB_RUN_ID: execucao, GITHUB_RUN_ATTEMPT: tentativa, GITHUB_REF: ref } = ambiente;
  if (ref !== 'refs/heads/develop' || !sha.test(commit ?? '') || !sha.test(arvore ?? '') ||
      !inteiro.test(execucao ?? '') || !inteiro.test(tentativa ?? '') || !semver.test(versao ?? '') ||
      !digest.test(manifestoSha256 ?? '') || !/^https:\/\/csharp-cash-homologacao\.[a-z0-9]+(?:-[a-z0-9]+)*\.workers\.dev$/.test(endereco ?? '') ||
      !Number.isFinite(Date.parse(data))) falhar('Identidade da homologação inválida.');
  if (metadados.commit !== commit || metadados.execucao !== execucao || !inteiro.test(metadados.tentativa ?? '') ||
      BigInt(metadados.tentativa) > BigInt(tentativa) || !Number.isFinite(Date.parse(metadados.compiladoEm))) {
    falhar('Identidade do artefato diverge da execução.');
  }
  return {
    esquema: 1, commit, arvore, versao, execucao, tentativa,
    tentativaBuild: metadados.tentativa, manifestoSha256, endereco, verificadoEm: data,
  };
}

export function validarPromocao({ recibo, execucao, jobs, repositorio, arvore, versao, metadados, manifestoSha256 }) {
  if (recibo?.esquema !== 1 || !sha.test(recibo.commit ?? '') || !sha.test(recibo.arvore ?? '') ||
      !inteiro.test(recibo.execucao ?? '') || !inteiro.test(recibo.tentativa ?? '') ||
      !digest.test(recibo.manifestoSha256 ?? '') || !semver.test(recibo.versao ?? '')) falhar('Recibo inválido.');
  if (execucao.status !== 'completed' || execucao.conclusion !== 'success' ||
      execucao.head_branch !== 'develop' || !['push', 'workflow_dispatch'].includes(execucao.event) ||
      execucao.path?.split('@')[0] !== '.github/workflows/ci.yml' ||
      execucao.repository?.full_name !== repositorio || execucao.head_repository?.full_name !== repositorio ||
      execucao.head_sha !== recibo.commit || String(execucao.id) !== recibo.execucao ||
      String(execucao.run_attempt) !== recibo.tentativa) falhar('Execução não comprova homologação aprovada.');
  const gate = jobs.find((job) => job.name === 'Validação da aplicação');
  const deploy = jobs.find((job) => job.name === 'Publicação de homologação na Cloudflare');
  if (gate?.conclusion !== 'success' || deploy?.conclusion !== 'success' ||
      !deploy.steps?.some((step) => step.name === 'Verificar HTTPS e integridade dos arquivos publicados' && step.conclusion === 'success') ||
      !deploy.steps?.some((step) => step.name === 'Arquivar recibo de homologação verificada' && step.conclusion === 'success')) {
    falhar('Publicação real e verificações obrigatórias não comprovadas.');
  }
  if (arvore !== recibo.arvore || versao !== recibo.versao || manifestoSha256 !== recibo.manifestoSha256 ||
      metadados.commit !== recibo.commit || metadados.execucao !== recibo.execucao ||
      metadados.tentativa !== recibo.tentativaBuild) falhar('Candidato difere do conteúdo homologado.');
}

async function lerJson(pasta) {
  return JSON.parse(await readFile(pasta, 'utf8'));
}

async function lerCandidato(pasta) {
  const manifesto = resolve(pasta, 'SHA256SUMS.txt');
  await verificarManifesto(resolve(pasta, 'csharp-cash'), manifesto);
  return {
    manifestoSha256: createHash('sha256').update(await readFile(manifesto)).digest('hex'),
    metadados: await lerJson(resolve(pasta, 'csharp-cash', 'metadados-build.json')),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [modo, pasta, arquivo, ...args] = process.argv.slice(2);
  if (modo === 'gerar') {
    const [arvore, versao, endereco] = args;
    const candidato = await lerCandidato(pasta);
    const recibo = criarRecibo({ ...candidato, ambiente: process.env, arvore, versao, endereco, data: new Date().toISOString() });
    await writeFile(arquivo, JSON.stringify(recibo, null, 2) + '\n', { flag: 'wx' });
    console.log('Recibo de homologação verificada gerado.');
  } else if (modo === 'validar') {
    const [arquivoExecucao, arquivoJobs, repositorio, arvore, versao] = args;
    const candidato = await lerCandidato(pasta);
    const recibo = await lerJson(arquivo);
    const execucao = await lerJson(arquivoExecucao);
    const jobs = (await lerJson(arquivoJobs)).jobs;
    validarPromocao({ ...candidato, recibo, execucao, jobs, repositorio, arvore, versao });
    console.log('Candidato de produção corresponde exatamente ao conteúdo homologado.');
  } else {
    falhar('Modo de recibo inválido.');
  }
}
