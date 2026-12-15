import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const versao = '(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)';
const release = new RegExp('^release/v' + versao + '$');
const sha = /^[a-f0-9]{40}$/;

export function ramoRelease(ramo) {
  return release.test(ramo);
}

export function ramoHomologacao(ramo) {
  return ramo === 'develop' || ramoRelease(ramo);
}

export function decidirHomologacao({ ramo, ramos, masterPublicado, versaoLocal, versaoMaster }) {
  if (!ramoHomologacao(ramo)) throw new Error('Branch de homologação inválida.');
  const candidatas = ramos.filter((nome) => nome.startsWith('release/'));
  if (candidatas.some((nome) => !ramoRelease(nome)) || candidatas.length > 1) {
    throw new Error('Reserva de homologação ambígua: revisar branches de release.');
  }
  if (!masterPublicado) return false;
  if (ramo === 'develop') return candidatas.length === 0 && versaoLocal === versaoMaster;
  return candidatas[0] === ramo;
}

export function validarBaseline({ master, tag, pais, ancestral, arvoreMaster, arvoreOrigem }) {
  if (!sha.test(master) || tag !== master) {
    throw new Error('Master não corresponde à última release publicada.');
  }
  if (ancestral) return master;
  if (
    pais.length !== 2 ||
    !sha.test(pais[1]) ||
    arvoreOrigem !== arvoreMaster ||
    !sha.test(arvoreMaster)
  ) {
    throw new Error('Origem da release anterior não comprovada.');
  }
  return pais[1];
}

function gh(...args) {
  return execFileSync('gh', args, {
    encoding: 'utf8',
    timeout: 30000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function api(caminho) {
  return JSON.parse(gh('api', caminho));
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function masterPublicado(repo, master, versaoMaster) {
  const registro = api('repos/' + repo + '/releases/latest');
  if (registro.tag_name !== 'v' + versaoMaster || registro.draft || registro.prerelease) {
    return false;
  }
  const tag = api('repos/' + repo + '/git/ref/tags/v' + versaoMaster);
  return (
    registro.tag_name === 'v' + versaoMaster &&
    !registro.draft &&
    !registro.prerelease &&
    registro.published_at &&
    tag.object?.type === 'commit' &&
    tag.object.sha === master
  );
}

function ramos(repo) {
  const paginas = JSON.parse(
    gh('api', '--paginate', '--slurp', 'repos/' + repo + '/branches?per_page=100'),
  );
  return paginas.flat().map((item) => item.name);
}

function contexto() {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) throw new Error('Repositório inválido.');
  return repo;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repo = contexto();
  const modo = process.argv[2];
  const master = api('repos/' + repo + '/git/ref/heads/master').object.sha;
  if (!sha.test(master)) throw new Error('SHA da master inválido.');
  if (modo === 'homologacao') {
    const manifesto = api('repos/' + repo + '/contents/package.json?ref=' + master);
    const versaoMaster = JSON.parse(Buffer.from(manifesto.content, 'base64')).version;
    const permitido = decidirHomologacao({
      ramo: process.env.GITHUB_REF_NAME,
      ramos: ramos(repo),
      masterPublicado: masterPublicado(repo, master, versaoMaster),
      versaoLocal: JSON.parse(readFileSync('package.json', 'utf8')).version,
      versaoMaster,
    });
    appendFileSync(process.env.GITHUB_OUTPUT, 'permitido=' + permitido + '\n');
    console.log(permitido ? 'Homologação disponível para esta branch.' : 'Homologação reservada.');
  } else if (modo === 'preparar') {
    if (ramos(repo).some((nome) => nome.startsWith('release/'))) {
      throw new Error('Já existe uma release ativa.');
    }
    const versaoMaster = JSON.parse(git('show', master + ':package.json')).version;
    if (!masterPublicado(repo, master, versaoMaster)) {
      throw new Error('Concluir ou recuperar a publicação anterior antes de preparar outra.');
    }
    let ancestral = true;
    try {
      git('merge-base', '--is-ancestor', master, 'HEAD');
    } catch (erro) {
      if (erro.status !== 1) throw erro;
      ancestral = false;
    }
    const pais = git('show', '-s', '--format=%P', master).split(' ');
    const base = validarBaseline({
      master,
      tag: master,
      pais,
      ancestral,
      arvoreMaster: git('rev-parse', master + '^{tree}'),
      arvoreOrigem: pais.length === 2 ? git('rev-parse', pais[1] + '^{tree}') : null,
    });
    git('merge-base', '--is-ancestor', base, 'HEAD');
    appendFileSync(process.env.GITHUB_OUTPUT, 'base=' + base + '\nmaster=' + master + '\n');
  } else {
    throw new Error('Modo de política de release inválido.');
  }
}
