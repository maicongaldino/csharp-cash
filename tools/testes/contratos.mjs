import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const input = readFileSync('tests/contratos/financeiro.json');
execFileSync(process.execPath, ['tools/testes/contratos.mjs'], {
  cwd: 'frontend',
  input,
  stdio: ['pipe', 'inherit', 'inherit'],
});
execFileSync(
  'dotnet',
  [
    'test',
    'tests/Cash.UnitTests',
    '-c',
    'Release',
    '--no-restore',
    '--filter',
    'FullyQualifiedName~ContratosFinanceiros',
  ],
  { cwd: 'backend', stdio: 'inherit' },
);
