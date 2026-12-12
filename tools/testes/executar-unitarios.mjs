import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { descobrirSuites } from './suites.mjs';

const { unitariasTs, unitariasMjs } = descobrirSuites();
const suites = unitariasTs.map((nome) => nome.slice('tests/'.length, -'.ts'.length));
mkdirSync('.test-build', { recursive: true });
const destino = mkdtempSync('.test-build/unit-');

try {
  execFileSync(
    process.execPath,
    ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.test.json', '--outDir', destino],
    { stdio: 'inherit' },
  );
  writeFileSync(destino + '/package.json', '{"type":"module"}\n');

  // O compilador mantém os imports sem extensão usados pelo Angular.
  // O bundle resolve esses imports locais para execução ESM no Node.
  await build({
    entryPoints: suites.map((suite) => `${destino}/tests/${suite}.js`),
    outdir: `${destino}/runner`,
    outbase: `${destino}/tests`,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    packages: 'external',
  });

  execFileSync(
    process.execPath,
    [
      '--test',
      ...(process.argv.includes('--coverage') ? ['--experimental-test-coverage'] : []),
      ...suites.map((suite) => `${destino}/runner/${suite}.js`),
      ...unitariasMjs,
    ],
    { stdio: 'inherit' },
  );
} finally {
  rmSync(destino, { recursive: true, force: true });
}
