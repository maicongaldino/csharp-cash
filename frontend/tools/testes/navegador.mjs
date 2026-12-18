import { accessSync, constants } from 'node:fs';
import { posix, win32 } from 'node:path';

export function candidatosNavegador(plataforma = process.platform, ambiente = process.env) {
  const explicito = ambiente.CHROME_BIN?.trim();
  if (explicito) return [explicito];
  if (plataforma === 'win32') {
    const bases = [
      ambiente.ProgramFiles,
      ambiente['ProgramFiles(x86)'],
      ambiente.LOCALAPPDATA,
    ].filter(Boolean);
    const caminhos = [
      ['Google', 'Chrome', 'Application', 'chrome.exe'],
      ['Microsoft', 'Edge', 'Application', 'msedge.exe'],
      ['Chromium', 'Application', 'chrome.exe'],
    ];
    return [
      ...new Set(caminhos.flatMap((partes) => bases.map((base) => win32.join(base, ...partes)))),
    ];
  }
  if (plataforma === 'darwin') {
    return [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ];
  }
  return [
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'microsoft-edge',
  ];
}

export function resolverNavegador(
  plataforma = process.platform,
  ambiente = process.env,
  existe = executavel,
) {
  const candidatos = candidatosNavegador(plataforma, ambiente);
  const separador = plataforma === 'win32' ? ';' : ':';
  const pastas = (ambiente.PATH ?? ambiente.Path ?? '').split(separador).filter(Boolean);
  const combinar = plataforma === 'win32' ? win32.join : posix.join;
  for (const candidato of candidatos) {
    const caminhos = /[\\/]/.test(candidato)
      ? [candidato]
      : pastas.map((pasta) => combinar(pasta, candidato));
    for (const caminho of caminhos) {
      if (existe(caminho)) return caminho;
    }
  }
  throw new Error(
    'Navegador Chromium não encontrado. Instale Chrome, Chromium ou Edge, ou configure CHROME_BIN com o caminho completo do executável.',
  );
}

function executavel(caminho) {
  try {
    accessSync(caminho, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
