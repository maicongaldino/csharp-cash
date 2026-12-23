import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function criarMetadadosBuild(ambiente, data = new Date()) {
  const { GITHUB_SHA: commit, GITHUB_RUN_ID: execucao, GITHUB_RUN_ATTEMPT: tentativa } = ambiente;
  if (commit === undefined && execucao === undefined && tentativa === undefined) {
    return { commit: null, execucao: null, tentativa: null, compiladoEm: null };
  }
  if (
    !/^[a-f0-9]{40}$/.test(commit ?? '') ||
    !/^[1-9]\d*$/.test(execucao ?? '') ||
    !/^[1-9]\d*$/.test(tentativa ?? '')
  ) {
    throw new Error('Identidade do build inválida ou incompleta.');
  }
  return { commit, execucao, tentativa, compiladoEm: data.toISOString() };
}

/** Identidade de um ensaio local; jamais inventar identificador de CI. */
export function criarMetadadosEnsaioLocal(commit, data = new Date()) {
  if (!/^[a-f0-9]{40}$/.test(commit ?? '')) throw new Error('Identidade local inválida.');
  return { commit, execucao: null, tentativa: null, compiladoEm: data.toISOString() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--ensaio-local')) {
    if (process.env.GITHUB_ACTIONS === 'true' || process.argv.length !== 3) {
      throw new Error('Ensaio local não pode ser usado como identidade de CI.');
    }
    const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
    const raiz = resolve(git('rev-parse', '--show-toplevel'));
    if (
      raiz !== resolve(process.cwd()) ||
      JSON.parse(readFileSync('frontend/package.json', 'utf8')).name !== 'csharp-cash'
    ) {
      throw new Error('Execute na raiz do checkout C#ASH a testar.');
    }
    if (git('status', '--porcelain')) throw new Error('Checkout de ensaio precisa estar limpo.');
    const metadados = criarMetadadosEnsaioLocal(git('rev-parse', 'HEAD'));
    writeFileSync(
      resolve(raiz, 'frontend/src/app/core/metadados-build.json'),
      JSON.stringify(metadados, null, 2) + '\n',
    );
    console.log('Identidade de ensaio LOCAL (sem execução de CI): ' + metadados.commit);
    process.exit(0);
  }
  const ambiente = process.argv.includes('--local') ? {} : process.env;
  const metadados = criarMetadadosBuild(ambiente);
  writeFileSync(
    new URL('../../src/app/core/metadados-build.json', import.meta.url),
    JSON.stringify(metadados, null, 2) + '\n',
  );
  console.log('Identidade do build: ' + (metadados.commit ?? 'local'));
}
