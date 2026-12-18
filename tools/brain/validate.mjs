import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, relative, dirname, basename, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const estadosTarefa = new Set([
  'planejada',
  'em_andamento',
  'bloqueada',
  'implementada',
  'integrada',
  'homologada',
  'cancelada',
]);
const estadosAdr = new Set(['proposta', 'aceita', 'rejeitada', 'substituida', 'revogada']);
const fases = new Set(['fundacao', 'confiabilidade', 'modernizacao', 'experiencia', 'portfolio']);
const idTarefa = /^CASH-\d{4}$/;
const idAdr = /^ADR-\d{4}$/;

function listarMarkdown(pasta) {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((item) => {
    if (item.name.startsWith('.') || item.isSymbolicLink()) return [];
    const caminho = resolve(pasta, item.name);
    return item.isDirectory()
      ? listarMarkdown(caminho)
      : item.name.endsWith('.md')
        ? [caminho]
        : [];
  });
}

// Dialeto deliberadamente restrito: chaves simples, valores escalares e lista
// de IDs em linha. Rejeita recursos YAML não utilizados pelo Brain.
function lerMetadados(texto, erro) {
  const bloco = texto.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!bloco) {
    erro('front matter YAML ausente ou inválido');
    return null;
  }
  const dados = new Map();
  for (const linha of bloco[1].split('\n')) {
    if (!linha.trim() || linha.trimStart().startsWith('#')) continue;
    const par = linha.match(/^([a-z_]+):[ \t]+(.+)$/);
    if (!par) {
      erro('linha YAML inválida: ' + linha);
      continue;
    }
    const [, chave, bruto] = par;
    if (dados.has(chave)) {
      erro('chave YAML duplicada: ' + chave);
      continue;
    }
    const valor = bruto.trim();
    if (chave === 'dependencias') {
      if (!/^\[(?:CASH-\d{4}(?:, *CASH-\d{4})*)?\]$/.test(valor)) {
        erro('lista de dependências inválida');
        continue;
      }
      dados.set(
        chave,
        valor
          .slice(1, -1)
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      );
    } else {
      if (!/^[a-zA-Z0-9_-]+$/.test(valor)) {
        erro('escalar YAML inválido: ' + chave);
        continue;
      }
      dados.set(chave, valor);
    }
  }
  return dados;
}

function semCodigo(texto) {
  let cerca = null;
  return texto
    .split('\n')
    .map((linha) => {
      const abertura = linha.match(/^ {0,3}(\x60{3,}|~{3,})(.*)$/);
      if (cerca) {
        if (
          abertura &&
          abertura[1][0] === cerca[0] &&
          abertura[1].length >= cerca.length &&
          !abertura[2].trim()
        )
          cerca = null;
        return '';
      }
      if (abertura) {
        cerca = abertura[1];
        return '';
      }
      return linha.replace(/(\x60+).*?\1/g, '');
    })
    .join('\n');
}

export function validarBrain(raiz) {
  const pasta = resolve(raiz, 'brain');
  const erros = [];
  const tarefas = new Map();
  const ids = new Set();
  let links = 0;
  if (!existsSync(pasta) || !statSync(pasta).isDirectory())
    return { erros: ['brain ausente'], arquivos: 0, tarefas: 0, adrs: 0, links: 0 };
  const arquivos = listarMarkdown(pasta);
  if (existsSync(resolve(raiz, 'AGENTS.md'))) arquivos.push(resolve(raiz, 'AGENTS.md'));
  for (const nome of ['INDEX.md', 'tarefas/INDEX.md', 'decisoes/INDEX.md']) {
    if (!existsSync(resolve(pasta, nome)))
      erros.push('brain/' + nome + ': índice obrigatório ausente');
  }
  let adrs = 0;
  for (const arquivo of arquivos) {
    const nome = relative(raiz, arquivo).split(sep).join('/');
    const erro = (mensagem) => erros.push(nome + ': ' + mensagem);
    const texto = readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');
    const tarefa = /^brain\/tarefas\/[^/]+\.md$/.test(nome) && basename(arquivo) !== 'INDEX.md';
    const adr = /^brain\/decisoes\/[^/]+\.md$/.test(nome) && basename(arquivo) !== 'INDEX.md';
    if (tarefa || adr) {
      const dados = lerMetadados(texto, erro);
      if (dados) {
        const id = dados.get('id');
        const status = dados.get('status');
        const permitidas = new Set(
          tarefa ? ['id', 'status', 'fase', 'dependencias'] : ['id', 'status'],
        );
        for (const chave of dados.keys())
          if (!permitidas.has(chave)) erro('chave desconhecida: ' + chave);
        if (!(tarefa ? idTarefa : idAdr).test(id ?? '') || basename(arquivo) !== id + '.md')
          erro('ID inválido ou diferente do nome do arquivo');
        if (id) {
          if (ids.has(id)) erro('ID duplicado: ' + id);
          ids.add(id);
        }
        if (!(tarefa ? estadosTarefa : estadosAdr).has(status)) erro('status inválido: ' + status);
        if (tarefa) {
          if (!fases.has(dados.get('fase'))) erro('fase inválida');
          const deps = dados.get('dependencias');
          if (!Array.isArray(deps)) erro('dependências ausentes');
          else {
            if (new Set(deps).size !== deps.length) erro('dependência duplicada');
            if (idTarefa.test(id ?? '')) tarefas.set(id, { deps, status, erro });
          }
        } else adrs++;
      }
    }
    // Convenção do Brain: links Markdown inline; links externos e âncoras
    // não são resolvidos. Não interpretar exemplos em blocos de código.
    for (const m of semCodigo(texto).matchAll(/!?\[[^\]\n]*\]\(([^)\n]+)\)/g)) {
      const bruto = m[1].trim();
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(bruto)) continue;
      const destino = bruto.replace(/^<([^>]+)>.*$/, '$1').split('#')[0];
      try {
        const alvo = resolve(dirname(arquivo), decodeURIComponent(destino));
        const rel = relative(raiz, alvo);
        links++;
        if (rel === '..' || rel.startsWith('..' + sep) || !existsSync(alvo))
          erro('link local inválido: ' + bruto);
      } catch {
        erro('link local malformado: ' + bruto);
      }
    }
  }
  const visitados = new Set();
  const ativos = new Set();
  function visitar(id) {
    if (ativos.has(id)) {
      tarefas.get(id).erro('ciclo de dependências: ' + [...ativos, id].join(' -> '));
      return;
    }
    if (visitados.has(id)) return;
    ativos.add(id);
    const tarefa = tarefas.get(id);
    for (const dep of tarefa.deps) {
      if (!tarefas.has(dep)) tarefa.erro('dependência inexistente: ' + dep);
      else {
        if (
          ['integrada', 'homologada'].includes(tarefa.status) &&
          !['integrada', 'homologada'].includes(tarefas.get(dep).status)
        )
          tarefa.erro('dependência não integrada: ' + dep);
        visitar(dep);
      }
    }
    ativos.delete(id);
    visitados.add(id);
  }
  for (const id of tarefas.keys()) visitar(id);
  return { erros, arquivos: arquivos.length, tarefas: tarefas.size, adrs, links };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const resultado = validarBrain(process.cwd());
  if (resultado.erros.length) {
    console.error(resultado.erros.join('\n'));
    process.exitCode = 1;
  } else
    console.log(
      'Brain válido: ' +
        resultado.arquivos +
        ' arquivos, ' +
        resultado.tarefas +
        ' tarefas, ' +
        resultado.adrs +
        ' ADRs, ' +
        resultado.links +
        ' links locais.',
    );
}
