import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const capturasRelease = new Map([
  ['dashboard-1440-escuro.png', 1440],
  ['dashboard-390-claro.png', 390],
  ['transacoes-1440-escuro.png', 1440],
]);

const inicioPng = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const fimPng = Buffer.from('0000000049454e44ae426082', 'hex');

export function validarCapturaRelease(nome, dados) {
  const largura = capturasRelease.get(nome);
  if (!largura) throw new Error('Captura inesperada: ' + nome);
  if (
    dados.length <= 45 ||
    dados.length > 1024 * 1024 ||
    !dados.subarray(0, inicioPng.length).equals(inicioPng) ||
    !dados.subarray(-fimPng.length).equals(fimPng)
  ) {
    throw new Error('PNG incompleto, inválido ou acima de 1 MiB: ' + nome);
  }
  if (dados.readUInt32BE(16) !== largura || dados.readUInt32BE(20) !== 900) {
    throw new Error('Captura com dimensões incorretas: ' + nome);
  }
}

export function validarCapturasRelease(pasta) {
  for (const nome of capturasRelease.keys()) {
    validarCapturaRelease(nome, readFileSync(join(pasta, nome)));
  }
}
