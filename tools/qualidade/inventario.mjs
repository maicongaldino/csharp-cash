import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const fonte = /^src\/.*\.(?:ts|html|css|scss|json)$/;
const config = /^(?:angular\.json|ngsw-config\.json|(?:tsconfig[^/]*|package)\.json|[^/]+\.cjs|eslint\.config\.js|\.github\/workflows\/.*\.yml)$/;
const ferramenta = /^(?:tools|tests)\/.*\.(?:ts|mjs|js|cjs|sh|jsonc?)$/;
const historico = /^tools\/(?:spikes|migracoes)\//;
const escapar = (valor) => valor.replace(/[.*+?^$${}()|[\]\\]/g, '\\$&');
const token = (valor) => new RegExp('(?<![a-zA-Z0-9_-])' + escapar(valor) + '(?![a-zA-Z0-9_-])');

/** Imports estáticos/lazy, referências de template/estilo e URL literal de Worker. */
export function referenciasFonte(caminho, texto) {
  if (!caminho.endsWith('.ts')) return [];
  const arquivo = ts.createSourceFile(caminho, texto, ts.ScriptTarget.Latest, true);
  const refs = new Set(ts.preProcessFile(texto, true, true).importedFiles.map((item) => item.fileName));
  function visitar(no) {
    if (ts.isPropertyAssignment(no) && ['templateUrl', 'styleUrl', 'styleUrls'].includes(no.name.getText(arquivo).replace(/['"]/g, ''))) {
      const valores = ts.isArrayLiteralExpression(no.initializer) ? no.initializer.elements : [no.initializer];
      for (const valor of valores) if (ts.isStringLiteralLike(valor)) refs.add(valor.text);
    }
    if (ts.isCallExpression(no) && no.expression.kind === ts.SyntaxKind.ImportKeyword &&
        no.arguments.length === 1 && ts.isStringLiteralLike(no.arguments[0])) {
      refs.add(no.arguments[0].text);
    }
    if (ts.isNewExpression(no) && no.expression.getText(arquivo) === 'URL' &&
        no.arguments?.length === 2 && ts.isStringLiteralLike(no.arguments[0]) &&
        no.arguments[1].getText(arquivo) === 'import.meta.url') {
      refs.add(no.arguments[0].text);
    }
    ts.forEachChild(no, visitar);
  }
  visitar(arquivo);
  return [...refs].filter((ref) => ref.startsWith('.')).sort();
}

function resolver(arquivos, origem, referencia) {
  const alvo = posix.normalize(posix.join(posix.dirname(origem), referencia));
  return [alvo, alvo + '.ts', alvo + '.json', alvo + '/index.ts', alvo.replace(/\.js$/, '.ts')]
    .find((nome) => arquivos.has(nome));
}

function configuracoesImplicitas(ativos, nome) {
  return ativos.filter(([caminho, texto]) => {
    if (!/^tsconfig[^/]*\.json$/.test(caminho)) return false;
    const opcoes = ts.parseConfigFileTextToJson(caminho, texto).config?.compilerOptions;
    return (nome.startsWith('@types/') && Array.isArray(opcoes?.types) &&
      opcoes.types.includes(nome.slice('@types/'.length).replace('__', '/'))) ||
      (nome === 'tslib' && opcoes?.importHelpers === true);
  }).map(([caminho]) => caminho).sort();
}

function consumidoresLock(pacotes, nome) {
  return Object.entries(pacotes).filter(([caminho]) => caminho).flatMap(([caminho, pacote]) =>
    ['dependencies', 'optionalDependencies', 'peerDependencies'].filter((tipo) =>
      Object.hasOwn(pacote[tipo] ?? {}, nome)).map((tipo) => ({
        caminho, tipo,
        opcional: tipo === 'optionalDependencies' ||
          (tipo === 'peerDependencies' && pacote.peerDependenciesMeta?.[nome]?.optional === true),
      })));
}

export function inventariar(arquivos, manifesto, lock = {}, caminhos = [...arquivos.keys()]) {
  const fontes = [...arquivos.keys()].filter((nome) => fonte.test(nome)).sort();
  const modulos = fontes.filter((nome) => nome.endsWith('.ts'));
  const entradas = ['src/main.ts'];
  const visitados = new Set();
  const naoResolvidos = [];
  function visitar(nome) {
    if (visitados.has(nome) || !arquivos.has(nome)) return;
    visitados.add(nome);
    for (const ref of referenciasFonte(nome, arquivos.get(nome))) {
      const destino = resolver(arquivos, nome, ref);
      if (destino) visitar(destino);
      else naoResolvidos.push({ origem: nome, referencia: ref });
    }
  }
  entradas.forEach(visitar);
  const ativos = [...arquivos].filter(([nome]) => !historico.test(nome));
  const pacotes = lock.packages ?? {};
  const dependencias = Object.entries({ ...manifesto.dependencies, ...manifesto.devDependencies })
    .map(([nome, versao]) => {
      const padrao = token(nome);
      const bin = pacotes['node_modules/' + nome]?.bin;
      const executaveis = typeof bin === 'string' ? [nome.split('/').pop()] : Object.keys(bin ?? {});
      return {
        nome, versao,
        fonte: fontes.filter((caminho) => padrao.test(arquivos.get(caminho))),
        configuracao: ativos.filter(([caminho, texto]) => config.test(caminho) && caminho !== 'package.json' && padrao.test(texto)).map(([caminho]) => caminho),
        ferramentas: ativos.filter(([caminho, texto]) => ferramenta.test(caminho) && padrao.test(texto)).map(([caminho]) => caminho),
        configuracaoImplicita: configuracoesImplicitas(ativos, nome),
        consumidoresLock: consumidoresLock(pacotes, nome),
        scriptsNpm: Object.entries(manifesto.scripts ?? {}).filter(([, comando]) =>
          padrao.test(comando) || executaveis.some((binario) => token(binario).test(comando)))
          .map(([nomeScript]) => nomeScript),
      };
    });
  // Apenas indícios: nomes dinâmicos e dependências implícitas de build podem não aparecer literalmente.
  const css = fontes.filter((nome) => /\.(?:css|scss)$/.test(nome)).map((nome) => arquivos.get(nome)).join('\n');
  const marcacoes = fontes.filter((nome) => /\.(?:html|ts)$/.test(nome)).map((nome) => arquivos.get(nome));
  const classes = [...new Set([...css.matchAll(/\.(cash-[a-z0-9-]+)/g)].map((item) => item[1]))].sort();
  const cssSemReferenciaLiteral = classes.filter((nome) => !marcacoes.some((texto) => token(nome).test(texto)));
  const scriptsHistoricos = caminhos.filter((nome) => historico.test(nome)).sort();
  const referenciasHistoricasAtivas = ativos.filter(([nome]) => config.test(nome) || ferramenta.test(nome) || fonte.test(nome))
    .filter(([nome, texto]) => nome !== 'tools/qualidade/inventario.mjs' && /tools\/(?:spikes|migracoes)\//.test(texto)).map(([nome]) => nome);
  return {
    entradas, modulos: modulos.length, alcancados: modulos.filter((nome) => visitados.has(nome)).length,
    modulosParaRevisar: modulos.filter((nome) => !visitados.has(nome)),
    naoResolvidos, dependencias, cssSemReferenciaLiteral,
    scriptsHistoricos, referenciasHistoricasAtivas,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const caminhos = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const arquivos = new Map(caminhos.filter((nome) => fonte.test(nome) || config.test(nome) || ferramenta.test(nome))
    .filter((nome) => !nome.endsWith('package-lock.json'))
    .map((nome) => [nome, readFileSync(nome, 'utf8')]));
  const manifesto = JSON.parse(readFileSync('package.json', 'utf8'));
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const resultado = inventariar(arquivos, manifesto, lock, caminhos);
  mkdirSync('.test-build', { recursive: true });
  writeFileSync('.test-build/inventario-codigo.json', JSON.stringify({
    commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    ...resultado,
  }, null, 2) + '\n');
  console.log('Inventário diagnóstico: ' + resultado.alcancados + '/' + resultado.modulos +
    ' módulos alcançados; ' + resultado.modulosParaRevisar.length + ' módulos e ' +
    resultado.cssSemReferenciaLiteral.length + ' classes para revisão. Nenhuma exclusão automática.');
}
