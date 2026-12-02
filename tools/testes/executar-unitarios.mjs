import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const destino = '.test-build';
try {
  mkdirSync(destino, { recursive: true });
  execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.test.json'], { stdio: 'inherit' });
  writeFileSync(destino + '/package.json', '{"type":"module"}\n');
  execFileSync(process.execPath, ['--test', destino + '/tests/aplicacao.test.js', destino + '/tests/backup.test.js', destino + '/tests/sqlite-client.test.js'], { stdio: 'inherit' });
} finally {
  rmSync(destino, { recursive: true, force: true });
}
