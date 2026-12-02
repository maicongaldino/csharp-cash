import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.CASH_ENSAIO_SEGURANCA !== 'true') {
  throw new Error('Execute somente no runner descartável.');
}
const manifesto = JSON.parse(readFileSync('package.json', 'utf8'));
delete manifesto.devDependencies['@angular-devkit/build-angular'];
manifesto.devDependencies.postcss = '8.5.34';
// Terser também pode ser usado pelo Vite; não confundir presença com uso de Webpack.
manifesto.overrides ??= {};
manifesto.overrides.terser = '5.51.3';
writeFileSync('package.json', JSON.stringify(manifesto, null, 2) + '\n');

const workspace = JSON.parse(readFileSync('angular.json', 'utf8'));
const { build, serve } = workspace.projects['csharp-cash'].architect;
build.builder = '@angular/build:application';
build.options.browser = build.options.main;
delete build.options.main;
build.options.outputPath = { base: 'dist/csharp-cash', browser: '' };
build.options.serviceWorker = build.options.ngswConfigPath;
delete build.options.ngswConfigPath;
serve.builder = '@angular/build:dev-server';
writeFileSync('angular.json', JSON.stringify(workspace, null, 2) + '\n');

// Manter importações CSS antes das diretivas Tailwind, conforme a sintaxe CSS.
const css = readFileSync('src/styles.css', 'utf8');
const importacao = "@import '@angular/material/prebuilt-themes/deeppurple-amber.css';";
writeFileSync('src/styles.css', importacao + '\n\n' + css.replace(importacao + '\n', ''));

const npm = (...args) => execFileSync('npm', args, { stdio: 'inherit', timeout: 300000 });
npm('install', '--package-lock-only', '--strict-peer-deps', '--no-audit', '--no-fund');
npm('ci', '--strict-peer-deps');
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
for (const pacote of ['@angular-devkit/build-angular', 'webpack', 'webpack-dev-server', 'http-proxy-middleware']) {
  const caminhos = Object.keys(lock.packages).filter(caminho => caminho.endsWith('node_modules/' + pacote));
  console.log(JSON.stringify({ pacote, caminhos }));
  if (caminhos.length) throw new Error('Dependência legada ainda presente: ' + pacote);
}
for (const [caminho, pacote] of Object.entries(lock.packages)) {
  if (caminho.endsWith('node_modules/terser')) console.log(JSON.stringify({ caminho, versao: pacote.version }));
  if (pacote.dependencies?.terser || pacote.optionalDependencies?.terser || pacote.peerDependencies?.terser) {
    console.log(JSON.stringify({ consumidor: caminho, dependencia: pacote.dependencies?.terser, opcional: pacote.optionalDependencies?.terser, peer: pacote.peerDependencies?.terser }));
  }
}
const explicacao = spawnSync('npm', ['explain', 'terser'], { stdio: 'inherit' });
if (explicacao.error) throw explicacao.error;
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
// A opção CLI output-path sobrescreve o objeto e pode reintroduzir browser/.
build.options.outputPath.base = 'dist/csharp-cash-subdiretorio';
writeFileSync('angular.json', JSON.stringify(workspace, null, 2) + '\n');
try {
  npm('run', 'build', '--', '--configuration', 'production', '--base-href', '/csharp-cash/', '--deploy-url', '/csharp-cash/');
} finally {
  build.options.outputPath.base = 'dist/csharp-cash';
  writeFileSync('angular.json', JSON.stringify(workspace, null, 2) + '\n');
}
npm('run', 'test:app', '--', '--subdiretorio');
const dados = JSON.stringify({ base: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), alteracoes: ['package.json', 'package-lock.json', 'angular.json', 'src/styles.css'].map(caminho => ({ caminho, conteudo: readFileSync(caminho, 'utf8') })) });
for (let inicio = 0; inicio < dados.length; inicio += 6000) {
  console.log('SEGURANCA_BLOCO ' + JSON.stringify({ inicio, dados: dados.slice(inicio, inicio + 6000) }));
}
console.log('SEGURANCA_VALIDADA ' + dados.length);
