import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const padrao = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;

export function validarVersao(versao, anterior, versaoLock, versaoRaizLock) {
  if (typeof versao !== 'string' || !padrao.test(versao)) {
    throw new Error('A versão estável deve usar MAJOR.MINOR.PATCH.');
  }
  if (versao !== versaoLock || versao !== versaoRaizLock) {
    throw new Error('Versão divergente entre package.json e package-lock.json.');
  }
  if (anterior === undefined) return;
  if (typeof anterior !== 'string' || !padrao.test(anterior)) {
    throw new Error('Versão anterior inválida.');
  }
  const atual = versao.split('.').map(BigInt);
  const base = anterior.split('.').map(BigInt);
  const diferenca = atual.findIndex((parte, i) => parte !== base[i]);
  if (diferenca === -1 || atual[diferenca] < base[diferenca]) {
    throw new Error('A release precisa de versão superior à da branch de produção.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pacote = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  const lock = JSON.parse(
    readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'),
  );
  const anterior = process.argv.includes('--release')
    ? JSON.parse(readFileSync(0, 'utf8')).version
    : undefined;
  validarVersao(pacote.version, anterior, lock.version, lock.packages[''].version);
  console.log('Versão validada: ' + pacote.version);
}
