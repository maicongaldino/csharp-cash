import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const regras = new Set(['git-rules.test.mjs', 'brain.test.mjs']);
const suites = readdirSync('tests', { recursive: true }).filter(
  (nome) => nome.includes('.test.') && !regras.has(nome),
);
if (!suites.length || suites.some((nome) => !nome.endsWith('.test.mjs')))
  throw new Error('Suíte transversal inválida');
execFileSync(process.execPath, ['--test', ...suites.map((nome) => join('tests', nome))], {
  stdio: 'inherit',
});
