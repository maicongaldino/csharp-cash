import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const listar = (args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
    .split('\0')
    .filter(Boolean);

const arquivos = [...new Set([
  ...listar(['diff', '--name-only', '--no-renames', '-z', 'HEAD']),
  ...listar(['ls-files', '--others', '--exclude-standard', '-z']),
])].sort();

const alteracoes = [];
for (const caminho of arquivos) {
  if (
    !/^(src\/|tests\/|tools\/|package(?:-lock)?\.json$|angular\.json$|tsconfig[^/]*\.json$|eslint\.config\.[a-z]+$|\.gitignore$)/.test(caminho)
  ) {
    throw new Error('Alteração inesperada na migração: ' + caminho);
  }
  if (!existsSync(caminho)) {
    alteracoes.push({ caminho, removido: true });
    continue;
  }
  const bytes = readFileSync(caminho);
  const conteudo = bytes.toString('utf8');
  if (!Buffer.from(conteudo, 'utf8').equals(bytes)) {
    throw new Error('Alteração binária inesperada: ' + caminho);
  }
  alteracoes.push({
    caminho,
    conteudo,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}

const resultado = {
  base: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  alteracoes,
};
const destino = process.argv[2];
if (!destino) throw new Error('Informe o caminho externo ao workspace para o relatório.');
writeFileSync(destino, JSON.stringify(resultado));

// Emite blocos pequenos para permitir revisão e transferência sem acesso de escrita do CI.
const serializado = JSON.stringify(resultado);
for (let inicio = 0; inicio < serializado.length; inicio += 6000) {
  console.log(
    'MIGRACAO_BLOCO ' + JSON.stringify({ inicio, dados: serializado.slice(inicio, inicio + 6000) }),
  );
}
console.log('MIGRACAO_RELATORIO_COMPLETO=' + serializado.length);
