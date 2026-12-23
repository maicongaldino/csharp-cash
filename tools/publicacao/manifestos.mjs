import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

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

const nomes = ['package.json', 'package-lock.json'];
const candidatos = nomes.concat(nomes.map((nome) => 'frontend/' + nome));
function resolver(existe, ler, historico) {
  const encontrados = candidatos.filter(existe);
  const prefixo = encontrados.includes('frontend/package.json') ? 'frontend/' : '';
  if (
    (!historico && !prefixo) ||
    encontrados.length !== 2 ||
    !nomes.every((nome) => encontrados.includes(prefixo + nome))
  )
    throw new Error('Ausência, mistura ou ambiguidade de layout da aplicação.');
  const [pacote, lock] = nomes.map((nome) => JSON.parse(ler(prefixo + nome)));
  validarVersao(pacote.version, undefined, lock.version, lock.packages?.['']?.version);
  return { pacote, lock };
}
export function manifestosLocais() {
  return resolver(existsSync, (nome) => readFileSync(nome, 'utf8'), false);
}
function validarSha(sha) {
  if (!/^[a-f0-9]{40}$/.test(sha ?? '')) throw new Error('SHA inválido');
}
export function manifestosGit(sha, cwd = process.cwd()) {
  validarSha(sha);
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const arquivos = new Set(
    git('ls-tree', '--name-only', '-r', sha, '--', ...candidatos).split('\n'),
  );
  return resolver(
    (nome) => arquivos.has(nome),
    (nome) => git('show', sha + ':' + nome),
    true,
  );
}
export function manifestosApi(sha, api) {
  validarSha(sha);
  const consultar = (nome) => api('contents' + (nome ? '/' + nome : '') + '?ref=' + sha);
  function listar(pasta) {
    const itens = consultar(pasta);
    if (!Array.isArray(itens) || itens.length >= 1000)
      throw new Error('Listagem incompleta da API');
    return itens.map((item) => item.path);
  }
  const arquivos = new Set(listar(''));
  if (arquivos.has('frontend')) for (const nome of listar('frontend')) arquivos.add(nome);
  return resolver(
    (nome) => arquivos.has(nome),
    (nome) => Buffer.from(consultar(nome).content, 'base64').toString('utf8'),
    true,
  );
}
