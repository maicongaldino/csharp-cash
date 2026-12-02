import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';

const etapas = [
  { major: 19, typescript: '~5.8.0' },
  { major: 20, typescript: '~5.9.0' },
  { major: 21, typescript: '~5.9.0' },
  { major: 22, typescript: '~6.0.0' },
];

const lerJson = (caminho) => JSON.parse(readFileSync(caminho, 'utf8'));
const instalado = (pacote) => lerJson(`node_modules/${pacote}/package.json`);

function executar(comando, argumentos, capturar = false) {
  if (!capturar) console.log('\n$ ' + comando + ' ' + argumentos.join(' '));
  const resultado = spawnSync(comando, argumentos, {
    encoding: 'utf8',
    stdio: capturar ? ['ignore', 'pipe', 'inherit'] : ['ignore', 'inherit', 'inherit'],
    timeout: 300_000,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, CI: 'true', NG_CLI_ANALYTICS: 'false' },
  });
  if (resultado.error) throw resultado.error;
  if (resultado.status !== 0) {
    throw new Error(`Falha em ${comando} ${argumentos.join(' ')}: ${resultado.status}`);
  }
  return resultado.stdout;
}

function npm(argumentos, capturar = false) {
  return executar('npm', argumentos, capturar);
}

function consulta(pacote, campo) {
  return JSON.parse(npm(['view', pacote, campo, '--json'], true));
}

function versaoEstavel(pacote, faixa) {
  const resposta = consulta(`${pacote}@${faixa}`, 'version');
  const versoes = (Array.isArray(resposta) ? resposta : [resposta]).filter((versao) =>
    /^\d+\.\d+\.\d+$/.test(versao),
  );
  versoes.sort((a, b) => {
    const partesA = a.split('.').map(Number);
    const partesB = b.split('.').map(Number);
    return partesB[0] - partesA[0] || partesB[1] - partesA[1] || partesB[2] - partesA[2];
  });
  if (!versoes[0]) throw new Error(`Nenhuma versão estável de ${pacote}@${faixa}.`);
  return versoes[0];
}

const pacotesComMigrations = [
  '@angular/cli',
  '@angular/core',
  '@angular/cdk',
  '@angular/material',
  'angular-eslint',
];

function migrar(pacote, anterior) {
  const atual = instalado(pacote);
  if (!anterior || anterior === atual.version || !atual['ng-update']?.migrations) return;
  if (Number(anterior.split('.')[0]) > Number(atual.version.split('.')[0])) {
    console.log(`Sem migration reversa: ${pacote} ${anterior} → ${atual.version}.`);
    return;
  }

  executar(process.execPath, [
    'node_modules/@angular/cli/bin/ng.js',
    'update',
    pacote,
    '--migrate-only',
    '--from=' + anterior,
    '--to=' + atual.version,
    '--allow-dirty',
  ]);
}

// Este roteiro é executado somente no checkout descartável do job de migração.
if (process.env.GITHUB_ACTIONS !== 'true' || process.env.CASH_MIGRACAO_DESCARTAVEL !== 'true') {
  throw new Error('Execute a migração somente no job descartável do GitHub Actions.');
}

const majorInicial = Number(instalado('@angular/core').version.split('.')[0]);
if (!Number.isInteger(majorInicial) || majorInicial < 18 || majorInicial > 22) {
  throw new Error('Baseline Angular incompatível com este roteiro.');
}
for (const etapa of etapas.filter(({ major }) => major > majorInicial)) {
  console.log(`\n=== Angular ${etapa.major} ===`);
  const anteriores = Object.fromEntries(
    pacotesComMigrations.map((pacote) => [pacote, instalado(pacote).version]),
  );
  const manifesto = lerJson('package.json');
  const lockAnterior = lerJson('package-lock.json');
  const core = versaoEstavel('@angular/core', etapa.major);
  const cli = versaoEstavel('@angular/cli', etapa.major);
  const material = versaoEstavel('@angular/material', etapa.major);
  for (const pacote of Object.keys(manifesto.dependencies)) {
    if (!pacote.startsWith('@angular/')) continue;
    manifesto.dependencies[pacote] =
      pacote === '@angular/cdk' || pacote === '@angular/material' ? material : core;
  }
  for (const pacote of Object.keys(manifesto.devDependencies)) {
    if (pacote === '@angular/compiler-cli') manifesto.devDependencies[pacote] = core;
    if (
      pacote === '@angular/cli' ||
      pacote === '@angular/build' ||
      pacote === '@angular-devkit/build-angular'
    ) {
      manifesto.devDependencies[pacote] = cli;
    }
  }

  const peers = consulta(`@angular/core@${core}`, 'peerDependencies');
  if (peers['zone.js']) {
    manifesto.dependencies['zone.js'] = versaoEstavel('zone.js', peers['zone.js']);
  }
  manifesto.devDependencies.typescript = versaoEstavel('typescript', etapa.typescript);
  manifesto.devDependencies['angular-eslint'] = versaoEstavel('angular-eslint', etapa.major);
  manifesto.devDependencies['typescript-eslint'] = versaoEstavel('typescript-eslint', 8);
  manifesto.devDependencies.esbuild = versaoEstavel('esbuild', 'latest');
  // Fixar os demais pacotes diretos já resolvidos evita atualizar bibliotecas não relacionadas.
  for (const grupo of ['dependencies', 'devDependencies']) {
    for (const [pacote, faixa] of Object.entries(manifesto[grupo])) {
      const resolvido = lockAnterior.packages[`node_modules/${pacote}`]?.version;
      if (resolvido && !pacote.startsWith('@angular/') && !pacote.startsWith('@angular-devkit/') && !['typescript', 'angular-eslint', 'typescript-eslint', 'zone.js', 'esbuild'].includes(pacote) && /^[~^]/.test(faixa)) {
        manifesto[grupo][pacote] = resolvido;
      }
    }
  }
  // Não há uso direto de webpack-dev-server: o builder mantém sua própria dependência.
  delete manifesto.devDependencies['webpack-dev-server'];
  // Workaround temporário recomendado pela equipe Angular CLI em #34798.
  // Restringir apenas o binding WASI do OXC; manter validação estrita dos peers.
  if (etapa.major === 22) {
    manifesto.overrides ??= {};
    manifesto.overrides['@oxc-parser/binding-wasm32-wasi'] = {
      ...manifesto.overrides['@oxc-parser/binding-wasm32-wasi'],
      '@napi-rs/wasm-runtime': '1.2.5',
    };
  }
  writeFileSync('package.json', JSON.stringify(manifesto, null, 2) + '\n');
  console.log(JSON.stringify({ core, cli, material, typescript: manifesto.devDependencies.typescript }));
  // A árvore anterior contém peers da versão anterior. Gerar lock novo no runner
  // evita que npm tente reconciliar simultaneamente duas majors incompatíveis.
  rmSync('node_modules', { recursive: true, force: true });
  rmSync('package-lock.json', { force: true });
  npm(['install', '--strict-peer-deps', '--no-audit', '--no-fund']);
  npm(['ls', '--depth=0']);

  for (const pacote of pacotesComMigrations) {
    if (existsSync(`node_modules/${pacote}/package.json`)) migrar(pacote, anteriores[pacote]);
  }

  executar(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'version']);
  npm(['run', 'typecheck']);
  npm(['run', 'test:unit']);
  npm(['run', 'build', '--', '--configuration', 'production']);
  console.log(`MIGRACAO_VALIDADA_MAJOR=${etapa.major}`);
}

npm(['run', 'brain:check']);
npm(['run', 'test:rules']);
npm(['run', 'test:smoke']);
executar(process.execPath, ['--test', 'tests/sqlite-migrations.test.mjs']);
npm(['run', 'audit:deps']);
npm(['run', 'test:app']);
npm([
  'run',
  'build',
  '--',
  '--configuration',
  'production',
  '--base-href',
  '/csharp-cash/',
  '--deploy-url',
  '/csharp-cash/',
  '--output-path',
  'dist/csharp-cash-subdiretorio',
]);
npm(['run', 'test:app', '--', '--subdiretorio']);
console.log('MIGRACAO_ANGULAR_22_VALIDADA');
