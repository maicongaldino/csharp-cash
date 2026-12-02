import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

if (process.env.GITHUB_ACTIONS !== 'true' || process.env.CASH_ENSAIO_DEPRECIACOES !== 'true') {
  throw new Error('Execute somente no runner descartável.');
}
function listar(pasta) {
  return readdirSync(pasta, { withFileTypes: true }).flatMap(entrada => {
    const caminho = join(pasta, entrada.name);
    return entrada.isDirectory() ? listar(caminho) : [caminho];
  });
}
const main = 'src/main.ts';
const original = readFileSync(main, 'utf8');
const atualizado = original.replace("import { provideAnimations } from '@angular/platform-browser/animations';\n", '').replace('    provideAnimations(),\n', '');
if (atualizado === original || atualizado.includes('provideAnimations')) throw new Error('Bootstrap inesperado.');
writeFileSync(main, atualizado);
for (const caminho of [...listar('src'), ...listar('tests')].filter(p => /\.(ts|html|mjs)$/.test(p))) {
  const fonte = readFileSync(caminho, 'utf8');
  if (/@angular\/(?:animations|platform-browser-dynamic|platform-browser\/animations)|\b(?:provideAnimations(?:Async)?|provideNoopAnimations|BrowserAnimationsModule|NoopAnimationsModule|platformBrowserDynamic)\b|\banimations\s*:\s*\[/.test(fonte)) {
    throw new Error('Uso legado encontrado: ' + caminho);
  }
}
const manifesto = JSON.parse(readFileSync('package.json', 'utf8'));
delete manifesto.dependencies['@angular/animations'];
delete manifesto.dependencies['@angular/platform-browser-dynamic'];
writeFileSync('package.json', JSON.stringify(manifesto, null, 2) + '\n');
const npm = (...args) => execFileSync('npm', args, { stdio: 'inherit', timeout: 300000 });
// O npm pode preservar um peer opcional do lock anterior mesmo sem consumidor direto.
const lockAnterior = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const depreciados = ['@angular/animations', '@angular/platform-browser-dynamic'];
for (const pacote of depreciados) {
  delete lockAnterior.packages[''].dependencies[pacote];
  for (const caminho of Object.keys(lockAnterior.packages)) {
    if (caminho.endsWith('node_modules/' + pacote)) delete lockAnterior.packages[caminho];
  }
}
writeFileSync('package-lock.json', JSON.stringify(lockAnterior, null, 2) + '\n');
// O npm reconcilia e valida o lock; não omitir dependências opcionais globalmente.
npm('install', '--package-lock-only', '--strict-peer-deps', '--no-audit', '--no-fund');
npm('ci', '--strict-peer-deps');
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
for (const pacote of ['@angular/animations', '@angular/platform-browser-dynamic']) {
  if (Object.keys(lock.packages).some(caminho => caminho.endsWith('node_modules/' + pacote))) {
    npm('explain', pacote);
    throw new Error('Pacote depreciado permanece: ' + pacote);
  }
}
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
const dados = JSON.stringify({ base: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), alteracoes: ['package.json', 'package-lock.json', main].map(caminho => ({ caminho, conteudo: readFileSync(caminho, 'utf8') })) });
for (let inicio = 0; inicio < dados.length; inicio += 6000) console.log('DEPRECIACAO_BLOCO ' + JSON.stringify({ inicio, dados: dados.slice(inicio, inicio + 6000) }));
console.log('DEPRECIACAO_VALIDADA ' + dados.length);
