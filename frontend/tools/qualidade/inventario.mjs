import { validarLimites } from './limites.mjs';
import { globSync } from 'node:fs';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { posix, relative, join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const fonte = /^src\/.*\.(?:ts|html|css|scss|sass|less|json)$/;
const folha = /\.(?:css|scss|sass|less)$/;
const config =
  /^(?:angular\.json|ngsw-config\.json|(?:tsconfig[^/]*|package)\.json|\.postcssrc(?:\.json)?|[^/]+\.cjs|eslint\.config\.js|\.github\/workflows\/.*\.yml)$/;
const ferramenta = /^(?:tools|tests)\/.*\.(?:ts|mjs|js|cjs|sh|py|jsonc?)$/;
const codigo = /\.(?:ts|mjs|js|cjs)$/;
const executavel = /^tools\/.*\.(?:mjs|js|cjs|sh|py)$/;
const documento =
  /^(?:README\.md|CONTRIBUTING\.md|SECURITY\.md|AGENTS\.md|brain\/infraestrutura\/.*\.md|docs\/.*\.md)$/;
const hook = /^\.githooks\//;
const historico = /^tools\/(?:spikes|migracoes)\//;
const escapar = (valor) => valor.replace(/[.*+?^$${}()|[\]\\]/g, '\\$&');
const token = (valor) => new RegExp('(?<![a-zA-Z0-9_-])' + escapar(valor) + '(?![a-zA-Z0-9_-])');

/** Imports estáticos/lazy, referências de template/estilo e URL literal de Worker. */
export function referenciasFonte(caminho, texto) {
  if (folha.test(caminho)) {
    const semComentarios = texto.replace(/\/\*[\s\S]*?\*\//g, '');
    return [
      ...new Set(
        [...semComentarios.matchAll(/@import\s+(?:url\(\s*)?(['"])(\.[^'"]+)\1/g)].map(
          (item) => item[2],
        ),
      ),
    ].sort();
  }
  if (!codigo.test(caminho)) return [];
  const arquivo = ts.createSourceFile(caminho, texto, ts.ScriptTarget.Latest, true);
  const refs = new Set(
    ts.preProcessFile(texto, true, true).importedFiles.map((item) => item.fileName),
  );
  function visitar(no) {
    if (
      ts.isPropertyAssignment(no) &&
      ['templateUrl', 'styleUrl', 'styleUrls'].includes(
        no.name.getText(arquivo).replace(/['"]/g, ''),
      )
    ) {
      const valores = ts.isArrayLiteralExpression(no.initializer)
        ? no.initializer.elements
        : [no.initializer];
      for (const valor of valores) if (ts.isStringLiteralLike(valor)) refs.add(valor.text);
    }
    if (
      ts.isCallExpression(no) &&
      no.expression.kind === ts.SyntaxKind.ImportKeyword &&
      no.arguments.length === 1 &&
      ts.isStringLiteralLike(no.arguments[0])
    ) {
      refs.add(no.arguments[0].text);
    }
    if (
      ts.isNewExpression(no) &&
      no.expression.getText(arquivo) === 'URL' &&
      no.arguments?.length === 2 &&
      ts.isStringLiteralLike(no.arguments[0]) &&
      no.arguments[1].getText(arquivo) === 'import.meta.url'
    ) {
      refs.add(no.arguments[0].text);
    }
    ts.forEachChild(no, visitar);
  }
  visitar(arquivo);
  return [...refs].filter((ref) => ref.startsWith('.')).sort();
}

function resolver(arquivos, origem, referencia) {
  const alvo = posix.normalize(posix.join(posix.dirname(origem), referencia));
  return [
    alvo,
    alvo + '.ts',
    alvo + '.json',
    alvo + '/index.ts',
    alvo.replace(/\.js$/, '.ts'),
  ].find((nome) => arquivos.has(nome));
}

function configuracoesImplicitas(ativos, nome) {
  return ativos
    .filter(([caminho, texto]) => {
      if (!/^tsconfig[^/]*\.json$/.test(caminho)) return false;
      const opcoes = ts.parseConfigFileTextToJson(caminho, texto).config?.compilerOptions;
      return (
        (nome.startsWith('@types/') &&
          Array.isArray(opcoes?.types) &&
          opcoes.types.includes(nome.slice('@types/'.length).replace('__', '/'))) ||
        (nome === 'tslib' && opcoes?.importHelpers === true)
      );
    })
    .map(([caminho]) => caminho)
    .sort();
}

function consumidoresLock(pacotes, nome) {
  return Object.entries(pacotes)
    .filter(([caminho]) => caminho)
    .flatMap(([caminho, pacote]) =>
      ['dependencies', 'optionalDependencies', 'peerDependencies']
        .filter((tipo) => Object.hasOwn(pacote[tipo] ?? {}, nome))
        .map((tipo) => ({
          caminho,
          tipo,
          opcional:
            tipo === 'optionalDependencies' ||
            (tipo === 'peerDependencies' && pacote.peerDependenciesMeta?.[nome]?.optional === true),
        })),
    );
}

/** Exportações nomeadas: consumo por namespace ou import dinâmico é conservador. */
export function inventariarExportacoes(arquivos) {
  const exportacoes = new Map();
  const usos = new Map();
  const ambiguos = new Set();
  const registrar = (mapa, caminho, nome) => {
    if (!mapa.has(caminho)) mapa.set(caminho, new Set());
    mapa.get(caminho).add(nome);
  };
  for (const [caminho, texto] of arquivos) {
    if (!codigo.test(caminho) || historico.test(caminho)) continue;
    const ast = ts.createSourceFile(caminho, texto, ts.ScriptTarget.Latest, true);
    const destino = (especificador) =>
      especificador && ts.isStringLiteralLike(especificador) && especificador.text.startsWith('.')
        ? resolver(arquivos, caminho, especificador.text)
        : undefined;
    for (const no of ast.statements) {
      if (ts.isImportDeclaration(no)) {
        const alvo = destino(no.moduleSpecifier);
        const nomes = no.importClause?.namedBindings;
        if (alvo && nomes) {
          if (ts.isNamespaceImport(nomes)) ambiguos.add(alvo);
          else
            for (const item of nomes.elements)
              registrar(usos, alvo, (item.propertyName ?? item.name).text);
        }
      }
      if (ts.isExportDeclaration(no)) {
        const alvo = destino(no.moduleSpecifier);
        if (no.exportClause && ts.isNamedExports(no.exportClause)) {
          for (const item of no.exportClause.elements) {
            registrar(exportacoes, caminho, item.name.text);
            if (alvo) registrar(usos, alvo, (item.propertyName ?? item.name).text);
          }
        } else if (alvo) ambiguos.add(alvo);
      }
      const modificadores = ts.canHaveModifiers(no) ? (ts.getModifiers(no) ?? []) : [];
      if (
        !modificadores.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ||
        modificadores.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
      )
        continue;
      if (ts.isVariableStatement(no)) {
        for (const item of no.declarationList.declarations) {
          if (ts.isIdentifier(item.name)) registrar(exportacoes, caminho, item.name.text);
        }
      } else if (no.name && ts.isIdentifier(no.name)) registrar(exportacoes, caminho, no.name.text);
    }
    function visitar(no) {
      if (
        ts.isCallExpression(no) &&
        no.arguments.length === 1 &&
        (no.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(no.expression) && no.expression.text === 'require'))
      ) {
        const alvo = destino(no.arguments[0]);
        if (alvo) ambiguos.add(alvo);
      }
      ts.forEachChild(no, visitar);
    }
    visitar(ast);
  }
  return [...exportacoes]
    .filter(([p]) => !ambiguos.has(p))
    .flatMap(([p, nomes]) =>
      [...nomes].filter((n) => !usos.get(p)?.has(n)).map((nome) => ({ caminho: p, nome })),
    )
    .sort((a, b) => a.caminho.localeCompare(b.caminho) || a.nome.localeCompare(b.nome));
}

/** Entradas operacionais e referências documentadas; não comprova código morto. */
export function inventariarFerramentas(arquivos, manifesto) {
  const caminhos = [...arquivos.keys()]
    .filter((p) => executavel.test(p) && !historico.test(p))
    .sort();
  const conjuntos = new Map(
    caminhos.map((p) => [p, { caminho: p, comandos: [], referencias: [], documentos: [] }]),
  );
  for (const [p, texto] of arquivos) {
    if (historico.test(p)) continue;
    const importados = new Set(referenciasFonte(p, texto).map((ref) => resolver(arquivos, p, ref)));
    for (const alvo of caminhos) {
      if (p === alvo) continue;
      const registro = conjuntos.get(alvo);
      if (documento.test(p)) {
        if (token(alvo).test(texto)) registro.documentos.push(p);
      } else if (config.test(p) || ferramenta.test(p) || hook.test(p)) {
        if (importados.has(alvo) || token(alvo).test(texto)) registro.referencias.push(p);
      }
    }
  }
  for (const alvo of caminhos) {
    conjuntos.get(alvo).comandos = Object.entries(manifesto.scripts ?? {})
      .filter(([, comando]) => token(alvo).test(comando))
      .map(([nome]) => nome);
  }
  const registros = [...conjuntos.values()];
  return {
    registros,
    semReferenciaLiteral: registros
      .filter((r) => !r.comandos.length && !r.referencias.length && !r.documentos.length)
      .map((r) => r.caminho),
  };
}

/** Dependências entre features e de camadas compartilhadas para features. */
export function inventariarFronteiras(arquivos) {
  const ocorrencias = [];
  const feature = (p) => /^src\/app\/features\/([^/]+)\//.exec(p)?.[1];
  for (const [origem, texto] of arquivos) {
    if (!/^src\/app\/(?:features|core|shared|design-system)\//.test(origem) || !codigo.test(origem))
      continue;
    for (const referencia of referenciasFonte(origem, texto)) {
      const alvo = resolver(arquivos, origem, referencia);
      if (alvo && feature(alvo) && feature(origem) !== feature(alvo))
        ocorrencias.push({ origem, alvo });
    }
  }
  return ocorrencias;
}

/** Entradas globais declaradas pelo Angular, inclusive configurações alternativas. */
function estilosGlobais(arquivos) {
  const texto = arquivos.get('angular.json');
  if (!texto) return [];
  const configuracao = ts.parseConfigFileTextToJson('angular.json', texto).config;
  const estilos = new Set();
  for (const projeto of Object.values(configuracao?.projects ?? {})) {
    const build = (projeto.architect ?? projeto.targets)?.build;
    for (const opcoes of [build?.options, ...Object.values(build?.configurations ?? {})]) {
      for (const entrada of opcoes?.styles ?? []) {
        const caminho = typeof entrada === 'string' ? entrada : entrada.input;
        if (typeof caminho === 'string') {
          const normalizado = posix.normalize(caminho);
          if (normalizado.startsWith('src/')) estilos.add(normalizado);
        }
      }
    }
  }
  return [...estilos].sort();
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
  for (const estilo of estilosGlobais(arquivos)) {
    if (arquivos.has(estilo)) visitar(estilo);
    else naoResolvidos.push({ origem: 'angular.json', referencia: estilo });
  }
  const ativos = [...arquivos].filter(([nome]) => !historico.test(nome));
  const pacotes = lock.packages ?? {};
  const dependencias = Object.entries({
    ...manifesto.dependencies,
    ...manifesto.devDependencies,
  }).map(([nome, versao]) => {
    const padrao = token(nome);
    const bin = pacotes['node_modules/' + nome]?.bin;
    const executaveis = typeof bin === 'string' ? [nome.split('/').pop()] : Object.keys(bin ?? {});
    return {
      nome,
      versao,
      fonte: fontes.filter((caminho) => padrao.test(arquivos.get(caminho))),
      configuracao: ativos
        .filter(
          ([caminho, texto]) =>
            config.test(caminho) && caminho !== 'package.json' && padrao.test(texto),
        )
        .map(([caminho]) => caminho),
      ferramentas: ativos
        .filter(([caminho, texto]) => ferramenta.test(caminho) && padrao.test(texto))
        .map(([caminho]) => caminho),
      configuracaoImplicita: configuracoesImplicitas(ativos, nome),
      consumidoresLock: consumidoresLock(pacotes, nome),
      scriptsNpm: Object.entries(manifesto.scripts ?? {})
        .filter(
          ([, comando]) =>
            padrao.test(comando) || executaveis.some((binario) => token(binario).test(comando)),
        )
        .map(([nomeScript]) => nomeScript),
    };
  });
  // Apenas indícios: nomes dinâmicos e dependências implícitas de build podem não aparecer literalmente.
  const css = fontes
    .filter((nome) => folha.test(nome))
    .map((nome) => arquivos.get(nome))
    .join('\n');
  const marcacoes = fontes
    .filter((nome) => /\.(?:html|ts)$/.test(nome))
    .map((nome) => arquivos.get(nome));
  const classes = [
    ...new Set([...css.matchAll(/\.(cash-[a-z0-9-]+)/g)].map((item) => item[1])),
  ].sort();
  const cssSemReferenciaLiteral = classes.filter(
    (nome) => !marcacoes.some((texto) => token(nome).test(texto)),
  );
  const scriptsHistoricos = caminhos.filter((nome) => historico.test(nome)).sort();
  const referenciasHistoricasAtivas = ativos
    .filter(([nome]) => config.test(nome) || ferramenta.test(nome) || fonte.test(nome))
    .filter(
      ([nome, texto]) =>
        nome !== 'tools/qualidade/inventario.mjs' && /tools\/(?:spikes|migracoes)\//.test(texto),
    )
    .map(([nome]) => nome);
  return {
    entradas,
    arquivosVersionados: [...caminhos].sort(),
    modulos: modulos.length,
    alcancados: modulos.filter((nome) => visitados.has(nome)).length,
    modulosParaRevisar: modulos.filter((nome) => !visitados.has(nome)),
    naoResolvidos,
    dependencias,
    cssSemReferenciaLiteral,
    folhasCssParaRevisar: fontes.filter((nome) => folha.test(nome) && !visitados.has(nome)),
    scriptsHistoricos,
    referenciasHistoricasAtivas,
    exportacoesParaRevisar: inventariarExportacoes(arquivos).filter((r) =>
      r.caminho.startsWith('src/'),
    ),
    ferramentas: inventariarFerramentas(arquivos, manifesto),
    fronteirasParaRevisar: inventariarFronteiras(arquivos),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const caminhos = globSync(
    ['src/**/*', 'public/**/*', 'tests/**/*', 'tools/**/*', '*', '.postcssrc.json'],
    { exclude: ['**/node_modules/**', '**/.wrangler/**'], withFileTypes: true },
  )
    .filter((item) => item.isFile())
    .map((item) => relative(process.cwd(), join(item.parentPath, item.name)).split(sep).join('/'))
    .sort();
  const arquivos = new Map(
    caminhos
      .filter(
        (nome) =>
          fonte.test(nome) ||
          config.test(nome) ||
          ferramenta.test(nome) ||
          documento.test(nome) ||
          hook.test(nome),
      )
      .filter((nome) => !nome.endsWith('package-lock.json'))
      .map((nome) => [nome, readFileSync(nome, 'utf8')]),
  );
  const manifesto = JSON.parse(readFileSync('package.json', 'utf8'));
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const projeto = ts.getParsedCommandLineOfConfigFile(
    'tsconfig.json',
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (erro) => {
        throw new Error(String(erro.messageText));
      },
    },
  );
  validarLimites(arquivos, projeto.options);
  const resultado = inventariar(arquivos, manifesto, lock, caminhos);
  mkdirSync('.test-build', { recursive: true });
  writeFileSync(
    '.test-build/inventario-codigo.json',
    JSON.stringify(
      {
        commit: process.env.GITHUB_SHA ?? null,
        ...resultado,
      },
      null,
      2,
    ) + '\n',
  );
  console.log(
    'Inventário diagnóstico: ' +
      resultado.alcancados +
      '/' +
      resultado.modulos +
      ' módulos alcançados; ' +
      resultado.modulosParaRevisar.length +
      ' módulos e ' +
      resultado.cssSemReferenciaLiteral.length +
      ' classes, ' +
      resultado.folhasCssParaRevisar.length +
      ' folhas de estilo, ' +
      resultado.exportacoesParaRevisar.length +
      ' exportações e ' +
      resultado.ferramentas.semReferenciaLiteral.length +
      ' ferramentas para revisão. Nenhuma exclusão automática.',
  );
}
