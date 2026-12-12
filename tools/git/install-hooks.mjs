import { execFileSync } from 'node:child_process';

try {
  let atual = '';
  try {
    atual = execFileSync('git', ['config', '--get', 'core.hooksPath'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch (erro) {
    if (erro.status !== 1) throw erro;
  }
  if (atual && atual !== '.githooks')
    throw new Error('Já existe core.hooksPath configurado; revise antes de substituir.');
  execFileSync('git', ['config', '--local', 'core.hooksPath', '.githooks']);
  console.log('Hooks Git habilitados neste clone.');
} catch (erro) {
  console.error(String(erro));
  process.exitCode = 1;
}
