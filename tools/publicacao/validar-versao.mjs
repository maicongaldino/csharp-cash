import { pathToFileURL } from 'node:url';
import { manifestosLocais, manifestosGit, validarVersao } from './manifestos.mjs';
export { validarVersao };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { pacote, lock } = manifestosLocais();
  const anterior = process.argv.includes('--release')
    ? manifestosGit(process.argv[3]).pacote.version
    : undefined;
  validarVersao(pacote.version, anterior, lock.version, lock.packages[''].version);
  console.log('Versão validada: ' + pacote.version);
}
