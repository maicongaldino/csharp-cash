import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  capturasRelease,
  validarCapturasRelease,
} from '../../frontend/tools/publicacao/capturas-release.mjs';

function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function identidadeGaleria(pasta, candidato, origem) {
  validarCapturasRelease(pasta);
  const nomes = [...capturasRelease.keys()].sort();
  const arquivos = readdirSync(pasta)
    .filter((nome) => nome !== 'galeria.json')
    .sort();
  if (JSON.stringify(arquivos) !== JSON.stringify(nomes)) {
    throw new Error('Arquivos inesperados na galeria.');
  }
  const metadados = readFileSync(join(candidato, 'csharp-cash/metadados-build.json'), 'utf8');
  const capturas = nomes.map((nome) => [nome, hash(readFileSync(join(pasta, nome)))]);
  return {
    esquema: 1,
    ...origem,
    manifestoSha256: hash(readFileSync(join(candidato, 'SHA256SUMS.txt'))),
    metadados: JSON.parse(metadados),
    capturas: Object.fromEntries(capturas),
  };
}

export function validarGaleria(pasta, candidato, origem) {
  const registrada = JSON.parse(readFileSync(join(pasta, 'galeria.json'), 'utf8'));
  if (JSON.stringify(registrada) !== JSON.stringify(identidadeGaleria(pasta, candidato, origem))) {
    throw new Error('Galeria não corresponde ao candidato e recibo homologados.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [modo, pasta, candidato, arquivoRecibo] = process.argv.slice(2);
  if (modo === 'gerar') {
    const origem = {
      commit: process.env.GITHUB_SHA,
      execucao: process.env.GITHUB_RUN_ID,
      tentativa: process.env.GITHUB_RUN_ATTEMPT,
      ramo: process.env.GITHUB_REF_NAME,
    };
    writeFileSync(
      join(pasta, 'galeria.json'),
      JSON.stringify(identidadeGaleria(pasta, candidato, origem), null, 2) + '\n',
      { flag: 'wx' },
    );
  } else if (modo === 'validar') {
    const { commit, execucao, tentativa, ramo } = JSON.parse(readFileSync(arquivoRecibo, 'utf8'));
    validarGaleria(pasta, candidato, { commit, execucao, tentativa, ramo });
  } else {
    throw new Error('Modo de galeria inválido.');
  }
}
