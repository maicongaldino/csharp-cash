import { execFileSync } from 'node:child_process';
import { descobrirSuites } from './suites.mjs';

const { infraestrutura } = descobrirSuites();
console.log('Suítes de infraestrutura: ' + infraestrutura.length);
execFileSync(process.execPath, ['--test', ...infraestrutura], { stdio: 'inherit' });
