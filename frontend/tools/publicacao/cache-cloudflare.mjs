import { readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HEADERS_SEGURANCA } from './headers-seguranca.mjs';

// Apenas bundles Angular com fingerprint no nome. Arquivos sem hash devem revalidar.
const bundle = /^[a-zA-Z][a-zA-Z0-9_-]*-[A-Z2-7]{8}\.(?:js|css)$/;

export function gerarHeaders(nomes) {
  const seguranca = Object.entries(HEADERS_SEGURANCA).map(
    ([nome, valor]) => '  ' + nome + ': ' + valor,
  );
  const blocos = [
    [
      '/*',
      '  ! Cache-Control',
      '  Cache-Control: public, max-age=0, must-revalidate',
      ...seguranca,
    ].join('\n'),
  ];
  const imutaveis = [...new Set(nomes.filter((nome) => bundle.test(nome)))].sort();
  // Workers Static Assets permite no máximo 100 regras. O excedente usa revalidação.
  for (const nome of imutaveis.slice(0, 99)) {
    blocos.push(
      '/' + nome + '\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable',
    );
  }
  return blocos.join('\n\n') + '\n';
}

export async function prepararCache(pasta) {
  const entradas = await readdir(pasta, { withFileTypes: true });
  const nomes = entradas.filter((entrada) => entrada.isFile()).map((entrada) => entrada.name);
  await writeFile(resolve(pasta, '_headers'), gerarHeaders(nomes));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw new Error('Informe a pasta do candidato.');
  await prepararCache(process.argv[2]);
}
