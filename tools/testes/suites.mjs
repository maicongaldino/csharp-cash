import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const regras = ['tests/brain.test.mjs', 'tests/git-rules.test.mjs'];
const migracoes = ['tests/sqlite-migrations.test.mjs'];
const unitariasMjs = [
  'tests/confirmacao.test.mjs',
  'tests/navegador.test.mjs',
  'tests/tema.test.mjs',
];

/** Cada arquivo de teste pertence a uma única suíte. */
export function classificarSuites(arquivos) {
  const nomes = [...new Set(arquivos)].sort();
  for (const nome of [...regras, ...migracoes, ...unitariasMjs]) {
    if (!nomes.includes(nome)) throw new Error('Suíte explícita ausente: ' + nome);
  }
  const unitariasTs = nomes.filter((nome) => nome.endsWith('.test.ts'));
  const separadas = new Set([...regras, ...migracoes, ...unitariasMjs]);
  const infraestrutura = nomes.filter((nome) => nome.endsWith('.test.mjs') && !separadas.has(nome));
  if (!unitariasTs.length || !infraestrutura.length) throw new Error('Suíte de testes vazia.');
  return { regras, migracoes, unitariasMjs, unitariasTs, infraestrutura };
}

export function descobrirSuites(raiz = process.cwd()) {
  const arquivos = [];
  function visitar(pasta) {
    for (const item of readdirSync(resolve(raiz, pasta), { withFileTypes: true })) {
      const nome = pasta + '/' + item.name;
      if (item.isSymbolicLink()) throw new Error('Link simbólico em tests: ' + nome);
      if (item.isDirectory()) visitar(nome);
      else if (item.isFile() && /\.test\.(?:ts|mjs)$/.test(nome)) arquivos.push(nome);
      else if (item.isFile() && /\.test\./.test(nome)) {
        throw new Error('Extensão de teste não reconhecida: ' + nome);
      }
    }
  }
  visitar('tests');
  return classificarSuites(arquivos);
}
