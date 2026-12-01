import { mkdirSync, cpSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const pasta = 'tools/spikes/sqlite';
const vendor = join(pasta, 'vendor');
mkdirSync(vendor, { recursive: true });
execFileSync('npm', ['install', '--prefix', vendor, '--no-save', '--package-lock=false', '--ignore-scripts', '@sqlite.org/sqlite-wasm@3.54.1-build1', 'dexie@4.2.1'], { stdio: 'inherit' });
cpSync(join(vendor, 'node_modules/@sqlite.org/sqlite-wasm/dist'), vendor, { recursive: true });
copyFileSync(join(vendor, 'node_modules/dexie/dist/dexie.mjs'), join(vendor, 'dexie.mjs'));
