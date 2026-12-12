import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const incrementos = ['nenhum', 'patch', 'minor', 'major'];
const tipos = {
  feat: 'minor',
  fix: 'patch',
  perf: 'patch',
  hotfix: 'patch',
  security: 'patch',
  docs: 'nenhum',
  style: 'nenhum',
  refactor: 'nenhum',
  test: 'nenhum',
  chore: 'nenhum',
  build: 'nenhum',
  ci: 'nenhum',
};

export function sugerirIncremento(mensagens) {
  let maior = 0;
  for (const mensagem of mensagens) {
    const titulo = mensagem.split(/\r?\n/, 1)[0];
    const formato = titulo.match(
      /^(?:\p{Extended_Pictographic}\uFE0F? )?([a-z]+)(?:\([a-z0-9-]+\))?(!)?: \S/u,
    );
    if (!formato || !Object.hasOwn(tipos, formato[1])) {
      throw new Error('Commit exige revisão manual: ' + titulo);
    }
    const incompatibilidade = formato[2] || /^BREAKING[ -]CHANGE: \S/m.test(mensagem);
    maior = Math.max(maior, incrementos.indexOf(incompatibilidade ? 'major' : tipos[formato[1]]));
  }
  return incrementos[maior];
}

export function incrementarVersao(versao, incremento) {
  if (typeof versao !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(versao)) {
    throw new Error('Versão estável inválida.');
  }
  if (!incrementos.includes(incremento)) throw new Error('Incremento inválido.');
  if (incremento === 'nenhum') return versao;
  const partes = versao.split('.').map(BigInt);
  const indice = 3 - incrementos.indexOf(incremento);
  partes[indice] += 1n;
  for (let i = indice + 1; i < 3; i++) partes[i] = 0n;
  return partes.join('.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [versao, escolha = 'auto'] = process.argv.slice(2);
  const mensagens = escolha === 'auto' ? JSON.parse(readFileSync(0, 'utf8')) : [];
  const incremento = escolha === 'auto' ? sugerirIncremento(mensagens) : escolha;
  console.log(incrementarVersao(versao, incremento));
}
