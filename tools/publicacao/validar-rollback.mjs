import { manifestosGit } from './manifestos.mjs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const sha = /^[a-f0-9]{40}$/;
// Alterações de escrita, leitura, recuperação e contrato financeiro exigem ensaio específico.
const caminhosCriticos = [
  'src/app/core/persistence',
  'src/app/core/backup',
  'src/app/core/repositories',
  'src/app/core/services/backup.service.ts',
  'src/app/core/services/app-state.service.ts',
  'src/app/core/services/config.service.ts',
  'src/app/core/services/preparar-alteracao-configuracao.ts',
  'src/app/core/services/carteira.service.ts',
  'src/app/core/services/fixos.service.ts',
  'src/app/core/services/transacoes.service.ts',
  'src/app/shared/models',
  'src/app/shared/validators',
  'src/app/shared/utils/validacao-financeira.util.ts',
  'src/app/shared/utils/monetario.util.ts',
  'src/app/core/utils/fila-operacoes.ts',
];

export function avaliarRollback({
  atual,
  destino,
  ancestral,
  commitsCriticos,
  sqliteAtual,
  sqliteDestino,
}) {
  if (!sha.test(atual) || !sha.test(destino) || atual === destino || !ancestral)
    throw new Error('Destino deve ser um commit anterior ancestral do publicado.');
  if (commitsCriticos.length || !sqliteAtual || sqliteAtual !== sqliteDestino) {
    throw new Error(
      'Persistência, schema ou SQLite sofreram alterações. Rollback exige análise específica e teste com cópia do banco.',
    );
  }
  return 'Triagem de compatibilidade aprovada. Ainda exige backup, revisão manual e teste de reabertura offline.';
}

/** Triagem conservadora somente leitura. Não realiza deploy, checkout ou restauração. */
export function triarRollbackGit(atual, destino, diretorio = process.cwd()) {
  if (!sha.test(atual ?? '') || !sha.test(destino ?? '') || atual === destino) {
    throw new Error('Informe os SHAs completos e distintos do candidato e do anterior.');
  }
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: diretorio,
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    }).trim();
  git('merge-base', '--is-ancestor', destino, atual);
  // Examinar também commits intermediários, mesmo que a alteração tenha sido revertida.
  const commitsCriticos = git(
    'log',
    '--full-history',
    '--format=%H',
    destino + '..' + atual,
    '--',
    ...caminhosCriticos.flatMap((nome) => [nome, 'frontend/' + nome]),
  )
    .split('\n')
    .filter(Boolean);
  const sqlite = (commit) => {
    const pacote = manifestosGit(commit, diretorio).lock;
    const entrada = pacote.packages?.['node_modules/@sqlite.org/sqlite-wasm'];
    if (!entrada?.version || !entrada?.integrity) return null;
    return JSON.stringify(entrada);
  };
  return avaliarRollback({
    atual,
    destino,
    ancestral: true,
    commitsCriticos,
    sqliteAtual: sqlite(atual),
    sqliteDestino: sqlite(destino),
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [atual, destino] = process.argv.slice(2);
  console.log(triarRollbackGit(atual, destino));
}
