import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.CASH_ENSAIO_ESLINT !== 'true') {
  throw new Error('Execute somente no runner descartável.');
}
const consultar = (pacote) => {
  const versoes = JSON.parse(execFileSync('npm', ['view', pacote + '@10', 'version', '--json'], { encoding: 'utf8' }));
  const estaveis = (Array.isArray(versoes) ? versoes : [versoes]).filter(v => /^10\.\d+\.\d+$/.test(v));
  if (!estaveis.length) throw new Error('Versão estável indisponível: ' + pacote);
  return estaveis.sort((a,b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
};
const manifesto = JSON.parse(readFileSync('package.json', 'utf8'));
manifesto.devDependencies.eslint = consultar('eslint');
// A configuração importa @eslint/js diretamente; declarar a dependência explicitamente.
manifesto.devDependencies['@eslint/js'] = consultar('@eslint/js');
console.log(JSON.stringify({ eslint: manifesto.devDependencies.eslint, js: manifesto.devDependencies['@eslint/js'] }));
writeFileSync('package.json', JSON.stringify(manifesto, null, 2) + '\n');
const npm = (...args) => execFileSync('npm', args, { stdio: 'inherit', timeout: 300000 });
npm('install', '--package-lock-only', '--strict-peer-deps', '--no-audit', '--no-fund');
npm('ci', '--strict-peer-deps');
npm('ls', 'eslint', '@eslint/js', '--all');
npm('run', 'audit:deps');
npm('audit', '--audit-level=low');
npm('run', 'brain:check');
npm('run', 'test:rules');
npm('run', 'test:coverage');
npm('run', 'test:smoke');
execFileSync(process.execPath, ['--test', 'tests/sqlite-migrations.test.mjs'], { stdio: 'inherit' });
npm('run', 'typecheck');
npm('run', 'lint');
npm('run', 'build', '--', '--configuration', 'production');
npm('run', 'test:app');
npm('run', 'build', '--', '--configuration', 'production,subdiretorio');
npm('run', 'test:app', '--', '--subdiretorio');
const dados = JSON.stringify({ base: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), alteracoes: ['package.json', 'package-lock.json'].map(caminho => ({ caminho, conteudo: readFileSync(caminho, 'utf8') })) });
for (let inicio = 0; inicio < dados.length; inicio += 6000) console.log('ESLINT_BLOCO ' + JSON.stringify({ inicio, dados: dados.slice(inicio, inicio + 6000) }));
console.log('ESLINT_VALIDADO ' + dados.length);
