import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  triarHomologacoes,
  extrairZipHomologado,
} from '../tools/publicacao/triar-rollback-homologado.mjs';
import { triarRollbackGit } from '../tools/publicacao/validar-rollback.mjs';

test('RollbackHomologado_QuandoBuildsDivergem_DeveUsarSomenteVinculosComprovados', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'cash-triagem-'));
  const git = (...args) => execFileSync('git', args, { cwd: pasta, encoding: 'utf8' }).trim();
  const commit = (mensagem) => {
    git('add', '.');
    git('commit', '-m', mensagem);
    return git('rev-parse', 'HEAD');
  };
  const repo = 'exemplo/cash';
  const gravar = (nome, texto) => writeFileSync(join(pasta, nome), texto);
  try {
    git('init', '-b', 'develop');
    git('config', 'user.name', 'Teste');
    git('config', 'user.email', 'teste@example.invalid');
    git('config', 'commit.gpgsign', 'false');
    gravar('package.json', '{"version":"0.0.1"}');
    gravar(
      'package-lock.json',
      JSON.stringify({
        version: '0.0.1',
        packages: {
          '': { version: '0.0.1' },
          'node_modules/@sqlite.org/sqlite-wasm': {
            version: '3.54.1',
            integrity: 'sha512-ficticio',
          },
        },
      }),
    );
    const base = commit('base');
    function integrar(pai, numero, data) {
      git('switch', '-c', 'pr-' + numero);
      gravar('visual.txt', numero);
      const head = commit('mudanca visual');
      git('switch', 'develop');
      git('merge', '--squash', 'pr-' + numero);
      const integradoSha = commit('integracao');
      const arvore = git('rev-parse', integradoSha + '^{tree}');
      const buildSha = git('commit-tree', arvore, '-p', pai, '-p', head, '-m', 'build');
      const manifestoSha256 = 'a'.repeat(64);
      const recibo = {
        esquema: 2,
        commit: integradoSha,
        arvore,
        versao: '0.0.1',
        execucao: numero,
        tentativa: '1',
        tentativaBuild: '1',
        manifestoSha256,
        endereco: 'https://csharp-cash-homologacao.exemplo.workers.dev',
        verificadoEm: data,
        origemBuild: 'pr',
        commitBuild: buildSha,
        execucaoBuild: numero + '0',
        prBuild: numero,
      };
      return {
        recibo,
        repositorio: repo,
        manifestoSha256,
        metadados: {
          commit: buildSha,
          execucao: recibo.execucaoBuild,
          tentativa: '1',
          compiladoEm: data,
        },
        execucao: {
          id: Number(numero),
          run_attempt: 1,
          status: 'completed',
          conclusion: 'success',
          head_branch: 'develop',
          event: 'push',
          path: '.github/workflows/cd-homologacao.yml',
          repository: { full_name: repo },
          head_repository: { full_name: repo },
          head_sha: integradoSha,
        },
        jobs: [
          { name: 'Validação da aplicação', conclusion: 'success' },
          { name: 'Localizar candidato previamente aprovado', conclusion: 'success' },
          {
            name: 'Publicação de homologação na Cloudflare',
            conclusion: 'success',
            steps: [
              {
                name: 'Verificar HTTPS e integridade dos arquivos publicados',
                conclusion: 'success',
              },
              { name: 'Arquivar recibo de homologação verificada', conclusion: 'success' },
              { name: 'Conferir identidade do build promovido', conclusion: 'success' },
            ],
          },
        ],
        integrado: { sha: integradoSha, tree: { sha: arvore }, parents: [{ sha: pai }] },
        build: { sha: buildSha, tree: { sha: arvore }, parents: [{ sha: pai }, { sha: head }] },
        pr: {
          number: Number(numero),
          merged_at: data,
          merge_commit_sha: integradoSha,
          base: { ref: 'develop', repo: { full_name: repo } },
          head: { sha: head, repo: { full_name: repo } },
        },
      };
    }
    const anterior = integrar(base, '1', '2026-12-01T12:00:00Z');
    const atual = integrar(anterior.recibo.commit, '2', '2026-12-02T12:00:00Z');
    assert.throws(() => triarRollbackGit(atual.build.sha, anterior.build.sha, pasta));
    assert.match(triarHomologacoes(atual, anterior, pasta), /revisão manual/);
    assert.throws(() => triarHomologacoes(anterior, atual, pasta), /ordem temporal/);
    for (const alterar of [
      (d) => {
        d.build.tree.sha = 'f'.repeat(40);
      },
      (d) => {
        d.recibo.manifestoSha256 = 'f'.repeat(64);
      },
      (d) => {
        d.execucao.conclusion = 'failure';
      },
      (d) => {
        d.pr.head.repo.full_name = 'outro/cash';
      },
      (d) => {
        d.build.parents[0].sha = base;
      },
      (d) => {
        d.metadados.commit = 'e'.repeat(40);
      },
    ]) {
      const invalido = structuredClone(atual);
      alterar(invalido);
      assert.throws(() => triarHomologacoes(invalido, anterior, pasta));
    }
    mkdirSync(join(pasta, 'src/app/core/backup'), { recursive: true });
    gravar('src/app/core/backup/alteracao.ts', '// crítico');
    const critico = commit('mudanca critica');
    const posterior = integrar(critico, '3', '2026-12-03T12:00:00Z');
    assert.throws(() => triarHomologacoes(posterior, atual, pasta), /análise específica/);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test('ZipHomologado_QuandoDigestOuEntradasDivergem_DeveBloquear', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'cash-zip-'));
  const [python, ...prefixo] = process.platform === 'win32' ? ['py', '-3'] : ['python3'];
  function zip(nome) {
    const caminho = join(pasta, 'fixture.zip');
    execFileSync(python, [
      ...prefixo,
      '-c',
      'import sys, zipfile; z=zipfile.ZipFile(sys.argv[1],"w"); z.writestr(sys.argv[2],"{}"); z.close()',
      caminho,
      nome,
    ]);
    return readFileSync(caminho);
  }
  const digest = (bytes) => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
  try {
    const bytes = zip('cash-recibo.json');
    const destino = join(pasta, 'valido');
    mkdirSync(destino);
    await assert.rejects(
      extrairZipHomologado(bytes, 'sha256:' + '0'.repeat(64), destino, 'recibo'),
      /Digest/,
    );
    assert.equal(existsSync(join(destino, 'recibo.zip')), false);
    await extrairZipHomologado(bytes, digest(bytes), destino, 'recibo');
    assert.equal(readFileSync(join(destino, 'cash-recibo.json'), 'utf8'), '{}');
    for (const [indice, nome] of [
      '../fora.json',
      'csharp-cash/../../fora.json',
      'outro.json',
      'csharp-cash/C:/fora.json',
    ].entries()) {
      const invalido = zip(nome);
      const dir = join(pasta, 'invalido-' + indice);
      mkdirSync(dir);
      await assert.rejects(extrairZipHomologado(invalido, digest(invalido), dir, 'candidato'));
      assert.equal(existsSync(join(dir, 'fora.json')), false);
    }
    assert.equal(existsSync(join(pasta, 'fora.json')), false);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
