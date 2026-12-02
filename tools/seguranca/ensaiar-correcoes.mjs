import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.CASH_ENSAIO_SEGURANCA !== 'true') {
  throw new Error('Execute somente no runner descartável.');
}
const manifesto = JSON.parse(readFileSync('package.json', 'utf8'));
manifesto.devDependencies.postcss = '8.5.34';
manifesto.overrides ??= {};
manifesto.overrides.postcss = '$postcss';
manifesto.overrides['http-proxy-middleware@^4.0.0'] = '4.2.2';
manifesto.overrides['terser@>=5.0.0 <5.51.3'] = '5.51.3';
writeFileSync('package.json', JSON.stringify(manifesto, null, 2) + '\n');
const npm = (...args) => execFileSync('npm', args, { stdio: 'inherit', timeout: 300000 });
npm('install', '--package-lock-only', '--strict-peer-deps', '--no-audit', '--no-fund');
// O lock anterior pode preservar versões transitivas apesar dos overrides.
// Aplicar apenas correções compatíveis sugeridas pelo npm, sem --force.
npm('audit', 'fix', '--package-lock-only', '--strict-peer-deps');
npm('ci', '--strict-peer-deps');
npm('ls', 'postcss', 'http-proxy-middleware', 'terser', '--all');
npm('run', 'audit:deps');
npm('audit', '--audit-level=moderate');
npm('run', 'brain:check');
npm('run', 'test:rules');
npm('run', 'test:coverage');
npm('run', 'test:smoke');
execFileSync(process.execPath, ['--test', 'tests/sqlite-migrations.test.mjs'], { stdio: 'inherit' });
npm('run', 'typecheck');
npm('run', 'lint');
npm('run', 'build', '--', '--configuration', 'production');
npm('run', 'test:app');
npm('run', 'build', '--', '--configuration', 'production', '--base-href', '/csharp-cash/', '--deploy-url', '/csharp-cash/', '--output-path', 'dist/csharp-cash-subdiretorio');
npm('run', 'test:app', '--', '--subdiretorio');
const dados = JSON.stringify({ base: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), alteracoes: ['package.json', 'package-lock.json'].map(caminho => ({ caminho, conteudo: readFileSync(caminho, 'utf8') })) });
for (let inicio = 0; inicio < dados.length; inicio += 6000) {
  console.log('SEGURANCA_BLOCO ' + JSON.stringify({ inicio, dados: dados.slice(inicio, inicio + 6000) }));
}
console.log('SEGURANCA_VALIDADA ' + dados.length);
