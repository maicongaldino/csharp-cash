import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function criarMetadadosBuild(ambiente, data = new Date()) {
  const { GITHUB_SHA: commit, GITHUB_RUN_ID: execucao, GITHUB_RUN_ATTEMPT: tentativa } = ambiente;
  if (commit === undefined && execucao === undefined && tentativa === undefined) {
    return { commit: null, execucao: null, tentativa: null, compiladoEm: null };
  }
  if (!/^[a-f0-9]{40}$/.test(commit ?? '') || !/^[1-9]\d*$/.test(execucao ?? '') || !/^[1-9]\d*$/.test(tentativa ?? '')) {
    throw new Error('Identidade do build inválida ou incompleta.');
  }
  return { commit, execucao, tentativa, compiladoEm: data.toISOString() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ambiente = process.argv.includes('--local') ? {} : process.env;
  const metadados = criarMetadadosBuild(ambiente);
  writeFileSync(new URL('../../src/app/core/metadados-build.json', import.meta.url), JSON.stringify(metadados, null, 2) + '\n');
  console.log('Identidade do build: ' + (metadados.commit ?? 'local'));
}
