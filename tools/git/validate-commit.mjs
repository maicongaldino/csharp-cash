import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const tipos = new Set([
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'test',
  'chore',
  'build',
  'ci',
  'perf',
  'revert',
]);

export function validarCommit(mensagem, branch) {
  const linhas = mensagem
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((linha) => !linha.startsWith('#'));
  const titulo = linhas.shift()?.trimEnd() ?? '';
  const erros = [];
  const formato = titulo.match(
    /^(\p{Extended_Pictographic}\uFE0F?) ([a-z]+)\(([a-z0-9]+(?:-[a-z0-9]+)*)\): (\S.*)$/u,
  );
  if (!formato || !tipos.has(formato[2])) erros.push('Use Gitmoji + tipo(escopo): descrição.');
  if ([...titulo].length > 72) erros.push('Título deve ter até 72 caracteres.');
  const texto = linhas.join('\n').trim();
  if (texto && linhas[0] !== '') erros.push('Separe título e corpo por uma linha vazia.');
  const referencias = linhas.filter((linha) => /^Refs:/i.test(linha.trim()));
  const id = branch.match(/(?:^|\/)(CASH-\d{4})(?:$|\/)/)?.[1];
  if (id) {
    const referencia = 'Refs: ' + id;
    if (
      referencias.length !== 1 ||
      referencias[0] !== referencia ||
      (texto !== referencia && !texto.endsWith('\n\n' + referencia))
    ) {
      erros.push('Finalize com ' + referencia + ' em parágrafo próprio.');
    }
  }
  const corpo = linhas
    .filter((linha) => !/^Refs:/i.test(linha.trim()))
    .join('\n')
    .trim();
  if (formato && !['docs', 'style'].includes(formato[2]) && !corpo)
    erros.push('Informe o contexto no corpo do commit.');
  return erros;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const mensagem = readFileSync(process.argv[2], 'utf8');
    const branch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
    const erros = validarCommit(mensagem, branch);
    if (erros.length) {
      console.error(erros.join('\n'));
      process.exitCode = 1;
    }
  } catch (erro) {
    console.error(String(erro));
    process.exitCode = 1;
  }
}
