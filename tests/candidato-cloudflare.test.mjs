import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gerarManifesto, verificarManifesto } from '../tools/publicacao/integridade-candidato.mjs';

async function criarCandidato(t) {
  const pasta = await mkdtemp(join(tmpdir(), 'cash-candidato-'));
  t.after(() => rm(pasta, { recursive: true, force: true }));
  const app = join(pasta, 'app');
  await mkdir(join(app, 'assets'), { recursive: true });
  await writeFile(join(app, 'index.html'), '<base href="/">');
  await writeFile(join(app, 'assets', 'sqlite3.wasm'), 'wasm fictício');
  return { app, manifesto: join(pasta, 'SHA256SUMS.txt') };
}

test('Candidato_QuandoIntegro_DeveValidarTodosOsArquivos', async (t) => {
  const { app, manifesto } = await criarCandidato(t);
  await gerarManifesto(app, manifesto);
  await verificarManifesto(app, manifesto);
});

test('Candidato_QuandoArquivoAlteradoOuAdicionado_DeveRejeitar', async (t) => {
  const { app, manifesto } = await criarCandidato(t);
  await gerarManifesto(app, manifesto);
  await writeFile(join(app, 'index.html'), 'alterado');
  await assert.rejects(verificarManifesto(app, manifesto), /integridade/i);
  await writeFile(join(app, 'index.html'), '<base href="/">');
  await writeFile(join(app, 'extra.js'), 'extra');
  await assert.rejects(verificarManifesto(app, manifesto), /integridade/i);
  await rm(join(app, 'extra.js'));
  await rm(join(app, 'index.html'));
  await assert.rejects(verificarManifesto(app, manifesto), /integridade/i);
});

test('Candidato_QuandoContemDadosOuSegredo_DeveRejeitar', async (t) => {
  const { app, manifesto } = await criarCandidato(t);
  for (const nome of [
    'backup.db',
    'backup.db.bak',
    'dados.sqlite3-wal',
    'dados.sqlite.backup',
    '.env.local',
    '.envrc',
    'private.pem',
    'bundle.js.map',
  ]) {
    await writeFile(join(app, nome), 'fictício');
    await assert.rejects(gerarManifesto(app, manifesto), /não permitido/i);
    await rm(join(app, nome));
  }
});

test('Candidato_QuandoContemLinkSimbolico_DeveRejeitar', async (t) => {
  const { app, manifesto } = await criarCandidato(t);
  await symlink(join(app, 'index.html'), join(app, 'atalho'));
  await assert.rejects(gerarManifesto(app, manifesto), /simbólico/i);
});
