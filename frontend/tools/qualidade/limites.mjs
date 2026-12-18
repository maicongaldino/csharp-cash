import ts from 'typescript';
import { resolve, relative, sep, isAbsolute } from 'node:path';

// Dívida delimitada da ADR-0005. Remover em CASH-0099 ou CASH-0103.
const legado = new Set([
  'design-system/components/aviso-recolhivel/aviso-recolhivel.component.ts -> core/services/movimento.service.ts',
  'shared/components/senha-backup/senha-backup.component.ts -> core/backup/politica-senha-backup.ts',
  'shared/components/copias-seguranca/copias-seguranca.component.ts -> core/backup/politica-senha-backup.ts',
  'shared/components/copias-seguranca/copias-seguranca.component.ts -> core/backup/criptografia-backup.ts',
  'shared/components/copias-seguranca/copias-seguranca.component.ts -> core/backup/copias-seguranca.ts',
]);

const local = (caminho) => relative(process.cwd(), caminho).split(sep).join('/');
const app = (caminho) => caminho.replace(/^src\/app\//, '');
export function validarLimites(arquivos, opcoes = {}) {
  const grafo = new Map();
  const config = {
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    ...opcoes,
    pathsBasePath: process.cwd(),
  };
  const host = {
    fileExists: (p) => arquivos.has(local(p)) || ts.sys.fileExists(p),
    readFile: ts.sys.readFile,
  };
  for (const [nome, texto] of arquivos) {
    if (!/\.(?:ts|[cm]?js)$/.test(nome)) continue;
    const origem = app(nome);
    const [camada, feature] = origem.split('/');
    const destinos = new Set();
    grafo.set(nome, destinos);
    function erro(motivo, ref) {
      throw new Error(nome + ' — ' + motivo + ': ' + ref);
    }
    const fonte = ts.createSourceFile(nome, texto, ts.ScriptTarget.Latest, true);
    function verificar(no) {
      if (
        (ts.isStringLiteralLike(no) || ts.isTemplateExpression(no)) &&
        /\.(?:component|page)\.ts$/.test(nome) &&
        /\b(?:select\s+[^;]+?\s+from|insert\s+into|delete\s+from|update\s+\w+\s+set|(?:create|drop|alter)\s+table)\b/i.test(
          no.getText(fonte),
        )
      )
        erro('SQL em componente', origem);
      ts.forEachChild(no, verificar);
    }
    verificar(fonte);
    for (const { fileName: ref } of ts.preProcessFile(texto, true, true).importedFiles) {
      if (
        /^(@capacitor(?:-community)?\/|@capawesome\/|cordova-plugin-)/.test(ref) &&
        !origem.startsWith('platform/mobile/')
      )
        erro('plugin fora de mobile', ref);
      const modulo = ts.resolveModuleName(ref, resolve(nome), config, host).resolvedModule;
      const caminho = local(modulo?.resolvedFileName ?? resolve(nome, '..', ref));
      if (caminho.startsWith('../') || isAbsolute(caminho) || /^(@?backend)(\/|$)/.test(ref))
        erro('módulo externo', ref);
      if (!modulo) continue;
      destinos.add(caminho);
      const alvo = app(caminho);
      const [tipo, outra] = alvo.split('/');
      if (
        tipo === 'platform' &&
        ['mobile', 'web'].includes(outra) &&
        ['core', 'features', 'shared', 'design-system'].includes(camada)
      )
        erro('implementação de plataforma', ref);
      if (tipo === 'features' && camada === 'features' && outra !== feature)
        erro('import entre features', ref);
      if (tipo === 'features' && ['core', 'shared', 'design-system', 'platform'].includes(camada))
        erro('dependência de feature', ref);
      if (camada === 'design-system' && tipo === 'shared') erro('domínio no design system', ref);
      if (
        ['shared', 'design-system'].includes(camada) &&
        tipo === 'core' &&
        !legado.has(origem + ' -> ' + alvo)
      )
        erro('dependência de core', ref);
    }
  }
  const visitados = new Set(),
    pilha = new Set();
  function visitar(nome) {
    if (pilha.has(nome)) throw new Error('ciclo: ' + [...pilha, nome].join(' -> '));
    if (visitados.has(nome)) return;
    pilha.add(nome);
    for (const destino of grafo.get(nome) ?? []) visitar(destino);
    pilha.delete(nome);
    visitados.add(nome);
  }
  for (const nome of grafo.keys()) visitar(nome);
}
