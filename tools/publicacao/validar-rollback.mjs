import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const sha = /^[a-f0-9]{40}$/;
const caminhosCriticos = ['src/app/core/persistence', 'src/app/core/backup', 'src/app/core/services/backup.service.ts', 'src/app/shared/models'];

export function avaliarRollback({ atual, destino, ancestral, commitsCriticos, sqliteAtual, sqliteDestino }) {
  if (!sha.test(atual) || !sha.test(destino) || atual === destino || !ancestral) throw new Error('Destino deve ser um commit anterior ancestral do publicado.');
  if (commitsCriticos.length || !sqliteAtual || sqliteAtual !== sqliteDestino) {
    throw new Error('Persistência, schema ou SQLite sofreram alterações. Rollback exige análise específica e teste com cópia do banco.');
  }
  return 'Triagem de compatibilidade aprovada. Ainda exige backup, revisão manual e teste de reabertura offline.';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [atual, destino] = process.argv.slice(2);
  if (!sha.test(atual ?? '') || !sha.test(destino ?? '')) throw new Error('Informe os SHAs completos publicado e anterior.');
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  git('merge-base', '--is-ancestor', destino, atual);
  const commitsCriticos = git('log', '--full-history', '--format=%H', destino + '..' + atual, '--', ...caminhosCriticos).split('\n').filter(Boolean);
  const sqlite = (commit) => JSON.stringify(JSON.parse(git('show', commit + ':package-lock.json')).packages['node_modules/@sqlite.org/sqlite-wasm'] ?? null);
  const sqliteAtual = sqlite(atual);
  const sqliteDestino = sqlite(destino);
  console.log(avaliarRollback({ atual, destino, ancestral: true, commitsCriticos, sqliteAtual: sqliteAtual === 'null' ? null : sqliteAtual, sqliteDestino }));
}
