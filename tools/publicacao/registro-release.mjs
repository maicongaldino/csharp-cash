import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validarVersao } from './validar-versao.mjs';
import {
  capturasRelease,
  validarCapturaRelease,
  validarCapturasRelease,
} from '../../frontend/tools/publicacao/capturas-release.mjs';

const semver = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const sha = /^[a-f0-9]{40}$/;
const digest = /^[a-f0-9]{64}$/;

export function validarRegistro({ versao, commit, manifesto, tags, releases }) {
  const tag = 'v' + versao;
  if (!semver.test(tag) || !sha.test(commit) || !digest.test(manifesto))
    throw new Error('Identidade de release inválida.');
  const estaveis = tags.filter((item) => semver.test(item.name));
  const existente = estaveis.find((item) => item.name === tag);
  for (const anterior of estaveis.filter((item) => item.name !== tag)) {
    validarVersao(versao, anterior.name.slice(1), versao, versao);
  }
  if (!estaveis.length) validarVersao(versao, '0.0.1', versao, versao);
  if (existente && existente.commit?.sha !== commit)
    throw new Error('Tag já pertence a outro commit.');
  const release = releases.find((item) => item.tag_name === tag);
  if (!release) return { tag, estado: 'nova', tagExiste: Boolean(existente) };
  if (
    !existente ||
    release.prerelease ||
    !release.body?.split('\n').includes('CASH-MANIFESTO-SHA256: ' + manifesto) ||
    !release.body?.split('\n').includes('CASH-COMMIT: ' + commit)
  ) {
    throw new Error('Release existente não corresponde ao candidato.');
  }
  return { tag, estado: release.draft ? 'rascunho' : 'publicada', tagExiste: true };
}

export function extrairNotas(changelog, versao) {
  const tag = 'v' + versao;
  if (!semver.test(tag)) throw new Error('Versão do changelog inválida.');
  const linhas = changelog.split(/\r?\n/);
  const inicios = linhas.flatMap((linha, i) => (linha.startsWith('## ' + tag + ' — ') ? [i] : []));
  if (inicios.length !== 1) throw new Error('Changelog da versão ausente ou duplicado.');
  const inicio = inicios[0];
  const fim = linhas.findIndex((linha, i) => i > inicio && linha.startsWith('## '));
  const secao = linhas.slice(inicio, fim < 0 ? undefined : fim);
  if (
    !secao.slice(1).some((linha) => /^- \S/.test(linha)) ||
    secao.some((linha) => /^CASH-(?:COMMIT|MANIFESTO-SHA256):/i.test(linha))
  ) {
    throw new Error('Changelog sem alterações ou com marcadores reservados.');
  }
  return secao.join('\n').trim();
}

function executar(...args) {
  return execFileSync('gh', args, {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
}

function listar(repo, caminho) {
  return JSON.parse(
    executar('api', '--paginate', '--slurp', 'repos/' + repo + '/' + caminho + '?per_page=100'),
  ).flat();
}

function consultar(repo, dados) {
  return validarRegistro({
    ...dados,
    tags: listar(repo, 'tags'),
    releases: listar(repo, 'releases'),
  });
}

function hash(arquivo) {
  return createHash('sha256').update(readFileSync(arquivo)).digest('hex');
}

function registrar(repo, dados, pasta) {
  const atual = consultar(repo, dados);
  const notas = extrairNotas(readFileSync('CHANGELOG.md', 'utf8'), dados.versao);
  const { tag } = atual;
  const arquivos = ['csharp-cash-' + tag + '.zip', 'SHA256SUMS.txt'];
  if (atual.estado !== 'publicada') validarCapturasRelease(pasta);
  if (!atual.tagExiste)
    executar(
      'api',
      '--method',
      'POST',
      'repos/' + repo + '/git/refs',
      '-f',
      'ref=refs/tags/' + tag,
      '-f',
      'sha=' + dados.commit,
    );
  const temporaria = mkdtempSync(join(tmpdir(), 'cash-release-'));
  try {
    if (atual.estado === 'nova') {
      const arquivoNotas = join(temporaria, 'notas.md');
      writeFileSync(
        arquivoNotas,
        notas +
          '\n\nCASH-COMMIT: ' +
          dados.commit +
          '\nCASH-MANIFESTO-SHA256: ' +
          dados.manifesto +
          '\n',
      );
      executar(
        'release',
        'create',
        tag,
        '--repo',
        repo,
        '--verify-tag',
        '--draft',
        '--title',
        'C#ASH ' + tag,
        '--notes-file',
        arquivoNotas,
      );
    }
    const release = JSON.parse(
      executar('release', 'view', tag, '--repo', repo, '--json', 'assets,isDraft'),
    );
    for (const nome of arquivos) {
      const destino = resolve(pasta, nome);
      if (!release.assets.some((asset) => asset.name === nome)) {
        if (!release.isDraft) throw new Error('Release publicada sem artefato esperado: ' + nome);
        executar('release', 'upload', tag, destino, '--repo', repo);
      }
      executar('release', 'download', tag, '--repo', repo, '--pattern', nome, '--dir', temporaria);
      if (hash(destino) !== hash(join(temporaria, nome)))
        throw new Error('Artefato existente diverge: ' + nome);
    }
    for (const nome of capturasRelease.keys()) {
      const destino = resolve(pasta, nome);
      if (release.isDraft) {
        // Capturas de uma nova execução podem variar. Somente o rascunho é atualizado.
        executar('release', 'upload', tag, destino, '--repo', repo, '--clobber');
      }
      executar('release', 'download', tag, '--repo', repo, '--pattern', nome, '--dir', temporaria);
      const baixada = join(temporaria, nome);
      validarCapturaRelease(nome, readFileSync(baixada));
      if (release.isDraft && hash(destino) !== hash(baixada)) {
        throw new Error('Captura anexada diverge: ' + nome);
      }
    }
    // Conferir de novo a identidade antes de tornar o rascunho público.
    const conferido = consultar(repo, dados);
    if (conferido.estado === 'rascunho')
      executar('release', 'edit', tag, '--repo', repo, '--draft=false', '--latest');
    else if (conferido.estado !== 'publicada') throw new Error('Registro perdeu a identidade.');
    console.log('GitHub Release verificada: ' + tag);
  } finally {
    rmSync(temporaria, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [modo, versao, commit, manifesto, pasta] = process.argv.slice(2);
  const repo = process.env.GITHUB_REPOSITORY;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo ?? ''))
    throw new Error('Repositório inválido.');
  const dados = { versao, commit, manifesto };
  if (modo === 'conferir') {
    extrairNotas(readFileSync('CHANGELOG.md', 'utf8'), versao);
    console.log(consultar(repo, dados).estado);
  } else if (modo === 'registrar' && pasta) registrar(repo, dados, pasta);
  else throw new Error('Modo de registro inválido.');
}
