import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

async function calcularManifesto(pasta) {
  const raiz = resolve(pasta);
  if (!(await lstat(raiz)).isDirectory()) throw new Error('Raiz do artefato inválida.');
  const arquivos = [];
  async function listar(diretorio) {
    for (const item of await readdir(diretorio, { withFileTypes: true })) {
      const caminho = resolve(diretorio, item.name);
      const nome = relative(raiz, caminho).split(sep).join('/');
      if (item.isSymbolicLink()) throw new Error('Link simbólico não permitido: ' + nome);
      if (
        /(?:^|\/)\.env[^/]*$/i.test(nome) ||
        /\.(?:db|sqlite)[^/]*$/i.test(nome) ||
        /\.(?:pem|key|map)$/i.test(nome)
      ) {
        throw new Error('Arquivo não permitido no artefato: ' + nome);
      }
      if (/[\r\n\\]/.test(nome)) throw new Error('Nome de arquivo inválido.');
      if (item.isDirectory()) await listar(caminho);
      else if (item.isFile())
        arquivos.push([
          nome,
          createHash('sha256')
            .update(await readFile(caminho))
            .digest('hex'),
        ]);
      else throw new Error('Entrada não regular no artefato: ' + nome);
    }
  }
  await listar(raiz);
  if (!arquivos.length) throw new Error('Artefato vazio.');
  arquivos.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return arquivos.map(([nome, hash]) => hash + '  ' + nome).join('\n') + '\n';
}

export async function gerarManifesto(pasta, manifesto) {
  await writeFile(manifesto, await calcularManifesto(pasta));
}

export async function verificarManifesto(pasta, manifesto) {
  const esperado = await readFile(manifesto, 'utf8');
  if (esperado !== (await calcularManifesto(pasta)))
    throw new Error('Integridade do candidato inválida.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [modo, pasta, manifesto] = process.argv.slice(2);
  if (!pasta || !manifesto || !['gerar', 'verificar'].includes(modo)) {
    throw new Error('Uso: integridade-candidato.mjs gerar|verificar PASTA MANIFESTO');
  }
  await (modo === 'gerar' ? gerarManifesto : verificarManifesto)(pasta, manifesto);
  console.log('Integridade do candidato: ' + modo + ' concluído.');
}
