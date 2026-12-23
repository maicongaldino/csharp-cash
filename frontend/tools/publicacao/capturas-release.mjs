import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';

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
  let bytesImagem = 0;
  for (let inicio = 8; inicio < dados.length; ) {
    if (dados.length - inicio < 12) throw new Error('PNG com bloco truncado: ' + nome);
    const tamanho = dados.readUInt32BE(inicio);
    const fim = inicio + 12 + tamanho;
    if (fim > dados.length) throw new Error('PNG com bloco truncado: ' + nome);
    const bloco = dados.subarray(inicio + 4, fim - 4);
    if (crc32(bloco) !== dados.readUInt32BE(fim - 4)) {
      throw new Error('PNG com CRC incorreto: ' + nome);
    }
    const tipo = bloco.toString('ascii', 0, 4);
    if (tipo === 'IDAT') bytesImagem += tamanho;
    if (tipo === 'IEND' && fim !== dados.length) {
      throw new Error('PNG contém dados após o bloco final: ' + nome);
    }
    inicio = fim;
  }
  if (!bytesImagem) throw new Error('PNG sem dados de imagem: ' + nome);
}

export function validarCapturasRelease(pasta) {
  for (const nome of capturasRelease.keys()) {
    validarCapturaRelease(nome, readFileSync(join(pasta, nome)));
  }
}
